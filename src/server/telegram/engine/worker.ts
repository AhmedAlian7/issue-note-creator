import { GrammyError } from "grammy";
import { createHash } from "node:crypto";
import { z } from "zod";
import { match, normalize } from "@/ai/matching";
import { parseIssueText, type ParsedDraft } from "@/ai/text";
import { groqTextExtractor } from "@/ai/text/groq";
import { firstNote } from "@/ai/text/rules";
import { productInput } from "@/lib/inputs";
import { ar } from "@/lib/i18n";
import { confirmNote, issuedNoteById } from "../../notes";
import { loadAiContext } from "../../ai-catalog";
import { changeCatalog } from "../../catalog";
import { db, type Prisma } from "../../db";
import type { Actor } from "../../permissions";
import { learnAlias } from "../../voice-alias";
import type { TelegramApi } from "../api";
import { botEnabled } from "../accounts";
import { sendNotePdf } from "../documents";
import { reviewMessage } from "../preview";
import { directAnswer, interpretAnswer } from "./answers";
import { questionPages, transition } from "./index";
import { reviewEdits } from "./review-edits";
import {
  draftData,
  initialSession,
  question,
  state,
  type Candidate,
  type Event,
  type Session,
  type Settings,
} from "./model";

const ttlKey = "telegram.draftExpiryMinutes";
const quantityKey = "telegram.quantityWarningThreshold";
const openStates = ["NEEDS_INFO", "REVIEW"];
const reminderWindow = 60_000;

async function settings(tx: Prisma.TransactionClient): Promise<Settings> {
  const rows = await tx.setting.findMany({
    where: { key: { in: [ttlKey, quantityKey] } },
  });
  const value = (key: string, fallback: number, max: number) =>
    z
      .int()
      .positive()
      .max(max)
      .safeParse(rows.find((row) => row.key === key)?.value).data ?? fallback;
  return {
    ttl: value(ttlKey, 30, 1440) * 60_000,
    quantityThreshold: value(quantityKey, 100, 2147483647),
  };
}

async function lockedSession(
  tx: Prisma.TransactionClient,
  chatId: number,
  userId: string,
) {
  // Serialize with revocation and other conversation events while allowing the
  // notes transaction to acquire foreign-key locks on the same user.
  await tx.$queryRaw`SELECT id FROM "User" WHERE id=${userId} FOR NO KEY UPDATE`;
  const link = await tx.telegramLink.findUnique({
    where: { userId },
    include: { user: { select: { active: true, role: true } } },
  });
  if (!link?.active || !link.user.active || link.chatId !== BigInt(chatId))
    return null;
  const row = await tx.telegramSession.findUnique({ where: { chatId } });
  if (!row || row.userId !== userId || !row.draftJson)
    return {
      session: initialSession(row?.draftVersion),
      actor: { id: userId, role: link.user.role },
    };
  return {
    actor: { id: userId, role: link.user.role },
    session: {
      ...draftData.parse(row.draftJson),
      state: state.parse(row.state),
      questions: question.array().parse(row.pendingQuestions),
      draftVersion: row.draftVersion,
      messageId: row.lastMessageId,
      expiresAt: row.expiresAt.getTime(),
    },
  };
}

async function save(
  tx: Prisma.TransactionClient,
  chatId: number,
  userId: string,
  session: Session,
) {
  const { state, questions, draftVersion, messageId, expiresAt, ...draftJson } =
    session;
  const data = {
    userId,
    state,
    pendingQuestions: questions,
    draftVersion,
    lastMessageId: messageId,
    expiresAt: new Date(expiresAt),
    draftJson,
  };
  await tx.telegramSession.upsert({
    where: { chatId },
    create: { ...data, chatId },
    update: data,
  });
}

async function edit(
  api: TelegramApi,
  chatId: number,
  messageId: number,
  text: string,
  keyboard?: Parameters<TelegramApi["sendMessage"]>[2],
) {
  try {
    await api.editMessageText(chatId, messageId, text, keyboard);
    return messageId;
  } catch (error) {
    if (!(error instanceof GrammyError) || error.error_code !== 400)
      throw error;
    if (error.description.includes("message is not modified")) return messageId;
    if (
      !/message to edit not found|message can't be edited/i.test(
        error.description,
      )
    )
      throw error;
    return (await api.sendMessage(chatId, text, keyboard)).message_id;
  }
}

async function apply(
  tx: Prisma.TransactionClient,
  actor: Actor,
  chatId: number,
  api: TelegramApi,
  previous: Session,
  event: Event,
) {
  let session = previous;
  let redraw = false;
  let notice: string | undefined;
  const t = ar.telegram;
  async function confirm(callbackId: string) {
    session = { ...session, confirmCallback: callbackId, edit: null };
    const [draft, ...remaining] = session.notes;
    const hash = createHash("sha256")
      .update(`telegram:${actor.id}:${chatId}:${session.messageId}:${session.draftVersion}`)
      .digest("hex");
    const id = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-8${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
    const receipt = session.receipt ?? id;
    try {
      if (!session.receipt) {
        await confirmNote(actor, id, undefined, undefined, {
          source: "TELEGRAM",
          telegramUserId: chatId,
          fields: {
            customerId: draft.customer.id,
            lines: draft.lines.map(({ productId, quantity, remarks }) => ({
              productId,
              quantity,
              remarks,
            })),
          },
          checkpoint: (issueTx, noteId) =>
            save(issueTx, chatId, actor.id, { ...session, receipt: noteId }),
        });
        session = { ...session, receipt: id };
      }
    } catch {
      notice = t.confirmFailed;
      redraw = true;
      return;
    }
    let caption: string;
    try {
      const note = await issuedNoteById(actor, receipt);
      if (!note?.number || !(await sendNotePdf(api, chatId, note)))
        throw new Error("Stored note PDF unavailable");
      caption = t.pdfCaption(note.number, note.customer.nameAr);
    } catch {
      notice = t.deliveryFailed;
      redraw = true;
      return;
    }
    const confirmed = session.messageId;
    session = {
      ...initialSession(session.draftVersion + 1),
      state: remaining.length ? "REVIEW" : "CONFIRMED",
      notes: remaining,
      expiresAt: event.now + event.settings.ttl,
      originalMessageId: null,
    };
    const text = t.confirmed + "\n" + caption;
    if (confirmed !== null)
      await edit(api, chatId, confirmed, text).catch(() => {
        console.error("Telegram confirmation preview update failed");
      });
    redraw = remaining.length > 0;
  }
  async function step(event: Event) {
    const next = transition(session, event);
    session = next.session;
    for (const action of next.actions) {
      switch (action.type) {
        case "parse":
          break; // The queue job resumes parsing after the PARSING state commits.
        case "render":
          redraw = true;
          break;
        case "reply":
          await api.sendMessage(chatId, action.text, action.keyboard);
          break;
        case "close":
          await edit(api, chatId, action.messageId, action.text);
          break;
        case "answer": {
          const values = await (process.env.GROQ_API_KEY &&
          process.env.PARSE_MODEL
            ? interpretAnswer(session, action.text).catch(() => [])
            : Promise.resolve([]));
          await step({
            ...event,
            now: Date.now(),
            type: "resolutions",
            values: values.length ? values : directAnswer(session, action.text),
          });
          break;
        }
        case "reviewEdit": {
          const result = await reviewEdits(tx, session, action.text);
          if (result) await step({ ...event, type: "reviewed", ...result });
          else {
            notice = t.editInvalid;
            redraw = true;
          }
          break;
        }
        case "confirm":
          await confirm(action.callbackId);
          break;
        case "lookup": {
          const { catalog, limits } = await loadAiContext(tx);
          const entries =
            action.question.kind === "customer"
              ? catalog.customers
              : catalog.products;
          const { candidates } = match(action.text, undefined, entries, limits);
          const matches = candidates.filter(
            (candidate) => candidate.score === 1,
          );
          await step({
            ...event,
            type: "matched",
            questionId: action.question.id,
            phrase: action.text,
            matches: matches.length
              ? matches
              : candidates.filter(
                  (candidate) => candidate.score >= limits.yellow,
                ),
            exact: matches.length > 0,
          });
          break;
        }
        case "create": {
          const fields = productInput.parse({
            nameAr: action.question.phrase,
            aliases: [],
            category: null,
          });
          const id = await changeCatalog(
            actor,
            { kind: "product", fields },
            { transaction: tx, keeperProduct: true },
          );
          await step({
            ...event,
            type: "created",
            questionId: action.question.id,
            product: { id, nameAr: fields.nameAr },
          });
          break;
        }
        case "alias":
          if (normalize(action.phrase)) {
            await learnAlias(
              actor,
              "product",
              action.productId,
              action.phrase,
              tx,
            ).catch((error) => {
              if (!(error instanceof RangeError)) throw error;
            });
          }
          break;
      }
    }
  }
  await step(event);
  if (redraw && session.state === "NEEDS_INFO") {
    const pages = questionPages(session);
    const page = Math.min(session.page, pages.length - 1);
    const { text, keyboard } = pages[page];
    const messageId =
      session.messageId === null
        ? (await api.sendMessage(chatId, text, keyboard)).message_id
        : await edit(api, chatId, session.messageId, text, keyboard);
    session = { ...session, page, messageId };
  } else if (redraw && session.state === "REVIEW") {
    const preview = reviewMessage(session, event.now);
    const text = notice ? notice + "\n\n" + preview.text : preview.text;
    const messageId =
      session.messageId === null
        ? (await api.sendMessage(chatId, text, preview.keyboard)).message_id
        : await edit(api, chatId, session.messageId, text, preview.keyboard);
    session = { ...session, messageId };
  }
  if (session !== previous) await save(tx, chatId, actor.id, session);
  return session.parse;
}

async function parseNotes(input: NonNullable<Session["parse"]>) {
  const { catalog, limits } = await loadAiContext();
  const notes: ParsedDraft[] = [];
  const deadline = Date.now() + 10_000;
  let text = input.text;
  do {
    const part = firstNote(text);
    const budget = deadline - Date.now();
    const extractor =
      budget > 0 && process.env.GROQ_API_KEY && process.env.PARSE_MODEL
        ? groqTextExtractor
        : undefined;
    const note = await parseIssueText(
      input.target === "append" ? part.text : text,
      { catalog, limits, extractor, timeoutMs: budget },
    );
    notes.push(note);
    text = input.target === "append" ? part.remainingText : "";
  } while (text);
  return notes;
}

async function recentCustomers(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<Candidate[]> {
  const notes = await tx.issueNote.findMany({
    where: {
      createdById: userId,
      status: "CONFIRMED",
      customer: { active: true },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    distinct: ["customerId"],
    take: 3,
    select: { customer: { select: { id: true, nameAr: true } } },
  });
  return notes.map((note) => note.customer);
}

type Input =
  | Extract<Event, { type: "text" | "button" | "new" | "cancel" }>
  | Extract<Event, { type: "new" | "cancel" | "tick" }>;
type WithoutTiming<T> = T extends unknown ? Omit<T, "settings" | "now"> : never;

export async function converse(
  chatId: number,
  userId: string,
  api: TelegramApi,
  input: WithoutTiming<Input>,
) {
  const processEvent = () =>
    db.$transaction(
      async (tx) => {
        const current = await lockedSession(tx, chatId, userId);
        if (!current) return null;
        if (current.session.parse && input.type !== "cancel")
          return current.session.parse;
        const processed = await tx.telegramUpdateLog.findUnique({
          where: { updateId: input.id },
        });
        if (processed?.status === "processed") return null;
        const pending = await apply(
          tx,
          current.actor,
          chatId,
          api,
          current.session,
          {
            ...input,
            now: Date.now(),
            settings: await settings(tx),
          },
        );
        if (!pending) await markProcessed(tx, input.id);
        return pending;
      },
      { timeout: 210_000 },
    );
  let pending = await processEvent();
  while (pending) {
    const parsing = pending;
    const notes = await parseNotes(parsing);
    await db.$transaction(
      async (tx) => {
        const current = await lockedSession(tx, chatId, userId);
        if (current?.session.parse?.updateId !== parsing.updateId) return;
        await apply(tx, current.actor, chatId, api, current.session, {
          type: "parsed",
          id: parsing.updateId,
          now: Date.now(),
          settings: await settings(tx),
          notes,
          recent: await recentCustomers(tx, userId),
        });
        await markProcessed(tx, parsing.updateId);
      },
      { timeout: 30_000 },
    );
    pending = parsing.updateId === input.id ? null : await processEvent();
  }
}

async function markProcessed(tx: Prisma.TransactionClient, id: number) {
  await tx.telegramUpdateLog.updateMany({
    where: { updateId: id },
    data: { status: "processed" },
  });
}

export async function sweepSessions(api: TelegramApi) {
  if (!(await botEnabled())) return;
  const rows = await db.telegramSession.findMany({
    where: {
      state: { in: openStates },
      expiresAt: { lte: new Date(Date.now() + reminderWindow) },
    },
    select: { chatId: true, userId: true },
  });
  for (const { chatId, userId } of rows) {
    try {
      await db.$transaction(
        async (tx) => {
          const id = Number(chatId);
          const current = await lockedSession(tx, id, userId);
          if (!current) return;
          await apply(tx, current.actor, id, api, current.session, {
            type: "tick",
            id: 0,
            now: Date.now(),
            settings: await settings(tx),
          });
        },
        { timeout: 30_000 },
      );
    } catch {
      console.error("Telegram session timer failed");
    }
  }
}
