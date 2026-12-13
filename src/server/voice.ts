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
  template: NoteTemplate = "ARABIC_STANDARD",
) {
  authorize(actor, "workspace");
  const saved = draftId
    ? await storedRecording(actor.id, draftId, template)
    : null;
  if (saved) return saved;
  const { catalog, limits, sets } = await loadAiContext(db, template);
  const providers =
    process.env.AI_PROVIDER === "fake"
      ? fixtureProviders(catalog)
      : { extractor: groqExtractor, transcriber: groqTranscriber };
  const result = await parseVoice(input, catalog, providers, limits, usage);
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
    return { ...result, recordingId };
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
  template: NoteTemplate,
) {
  const row = await db.recording.findUnique({
    where: { id, createdById: userId },
    select: { id: true, transcript: true, parsedJson: true },
  });
  if (!row) return null;
  const { template: recorded = "ARABIC_STANDARD", ...draft } =
    row.parsedJson as VoiceResult["draft"] & { template?: NoteTemplate };
  if (recorded !== template) throw new Error("Recording template mismatch");
  return {
    recordingId: row.id,
    transcript: row.transcript,
    draft,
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
