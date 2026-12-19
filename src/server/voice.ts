import { normalize } from "@/ai/matching";
import { Prisma } from "@/generated/prisma/client";
import type { VoiceResult } from "@/ai/pipeline";
import { db } from "./db";
import { authorize, type Actor } from "./permissions";
import { transcriptInput } from "@/ai/contracts";
import type { NoteTemplate } from "@/generated/prisma/enums";
import { loadAiContext } from "./ai-catalog";
import { expandMatchedSets } from "@/lib/product-sets";
import {
  fixtureProviders,
  fixtureEdits,
  fixtureSpeech,
} from "@/ai/fixture-provider";
import { FakeTranscriber } from "@/ai/fakes";

import type { EditContext } from "@/ai/edits";

import { parseVoice, verifyLine } from "@/ai/pipeline";
import { extractEdits, groqExtractor, groqTranscriber } from "@/ai/groq";

// One fixed window per active account in the single application process.
const windows = new Map<string, { start: number; count: number }>();
export function allowVoiceRequest(userId: string, now = Date.now()) {
  for (const [id, window] of windows)
    if (now - window.start >= 60000) windows.delete(id);
  const window = windows.get(userId) ?? { start: now, count: 0 };
  windows.set(userId, window);
  return ++window.count <= 10;
}
export async function processVoice(
  actor: Actor,
  input: string | Blob,
  usage: (n: number) => void,
  draftId?: string,
  template?: NoteTemplate,
) {
  authorize(actor, "workspace");
  const saved = draftId
    ? await storedRecording(actor.id, draftId, template)
    : null;
  if (saved) return saved;
  const selectedTemplate = template;
  // Without a selection, identify a named picture customer before sending any catalog to extraction.
  if (!template) {
    const customers = await db.customer.findMany({
      where: { active: true, defaultTemplate: "ENGLISH_PICTURE" },
      select: { nameAr: true, aliases: true },
    });
    if (
      customers.length &&
      typeof input !== "string" &&
      process.env.AI_PROVIDER !== "fake"
    ) {
      const { catalog } = await loadAiContext(db, "ARABIC_STANDARD");
      const speech = await groqTranscriber.transcribe(input, catalog);
      usage(speech.tokens);
      input = speech.text;
    }
    const first =
      typeof input === "string"
        ? input
            .trim()
            .replace(/^[اإ]ذن\s+(?:صرف\s+)?/u, "")
            .split(/[،,\n]/)[0]
            .split(/\s+/)
        : [];
    const matches = customers.filter((c) =>
      [c.nameAr, ...c.aliases].some(
        (name) =>
          normalize(name) ===
          normalize(first.slice(0, name.trim().split(/\s+/).length).join(" ")),
      ),
    );
    template = matches.length === 1 ? "ENGLISH_PICTURE" : "ARABIC_STANDARD";
  }
  const { catalog, limits, sets, defaultCustomerFor } = await loadAiContext(
    db,
    template,
  );
  const providers =
    process.env.AI_PROVIDER === "fake"
      ? fixtureProviders(catalog)
      : { extractor: groqExtractor, transcriber: groqTranscriber };
  const result = await parseVoice(input, catalog, providers, limits, usage);
  const customer = result.draft.customer;
  if (!customer.customerId && !customer.spokenText.trim()) {
    const fallback = defaultCustomerFor(result.draft.lines);
    if (fallback) {
      const { id, nameAr } = fallback;
      result.draft.customer = {
        customerId: id,
        spokenText: "",
        level: "GREEN",
        unmatched: false,
        confidence: 1,
        candidates: [{ id, nameAr, score: 1 }],
      };
      template = selectedTemplate ?? fallback.defaultTemplate;
    }
  }
  if (!catalog.english)
    result.draft.lines = expandMatchedSets(result.draft.lines, sets, 500).map(
      (line) =>
        line.level === "GREEN" && line.productId && sets.has(line.productId)
          ? { ...line, level: "YELLOW" }
          : line,
    );
  try {
    const { id: recordingId } = await db.recording.create({
      data: {
        id: draftId,
        createdById: actor.id,
        transcript: result.transcript,
        parsedJson: { ...result.draft, template },
      },
      select: { id: true },
    });
    return { ...result, draft: { ...result.draft, template }, recordingId };
  } catch (error) {
    if (
      draftId &&
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const concurrent = await storedRecording(actor.id, draftId, template);
      if (concurrent) return concurrent;
    }
    throw error;
  }
}

async function storedRecording(
  userId: string,
  id: string,
  template?: NoteTemplate,
) {
  const row = await db.recording.findUnique({
    where: { id, createdById: userId },
    select: { id: true, transcript: true, parsedJson: true },
  });
  if (!row) return null;
  const { template: recorded = "ARABIC_STANDARD", ...draft } =
    row.parsedJson as VoiceResult["draft"] & { template?: NoteTemplate };
  if (template && recorded !== template)
    throw new Error("Recording template mismatch");
  return {
    recordingId: row.id,
    transcript: row.transcript,
    draft: { ...draft, template: recorded },
  };
}

export async function processEdit(
  actor: Actor,
  current: EditContext,
  input: string | Blob,
  template: NoteTemplate = "ARABIC_STANDARD",
) {
  authorize(actor, "note.create");
  const { catalog, limits } = await loadAiContext(db, template);
  const fake = process.env.AI_PROVIDER === "fake";
  const transcriber = fake
    ? new FakeTranscriber(fixtureSpeech.edit)
    : groqTranscriber;
  const transcript = transcriptInput.parse(
    typeof input === "string"
      ? input
      : (await transcriber.transcribe(input, catalog)).text,
  );
  const { operations } = fake
    ? fixtureEdits(transcript, current)
    : (await extractEdits(transcript, current, catalog)).draft;
  const keys = new Set(current.lines.map((l) => l.key));
  const verified = operations.map((op) => {
    if (op.op === "addLine")
      return {
        op: op.op,
        line: verifyLine(op.line, transcript, catalog, limits),
      };
    if (op.op === "changeCustomer") {
      if (!catalog.customers.some((c) => c.id === op.customerId))
        throw Error("Unknown customer");
    } else if (op.op === "changeProduct") {
      if (!keys.has(op.key)) throw Error("Unknown line");
      return {
        op: op.op,
        key: op.key,
        line: verifyLine(
          {
            spokenText: op.spokenText,
            productId: op.productId,
            quantity: null,
            quantityText: null,
            remarks: null,
            confidence: 0,
          },
          transcript,
          catalog,
          limits,
        ),
      };
    } else if (op.key !== null && !keys.has(op.key))
      throw Error("Unknown line");
    else if (op.op === "removeLine") keys.delete(op.key);
    return op;
  });
  return { transcript, operations: verified };
}
