import { GrammyError } from "grammy";
import { createHash } from "node:crypto";
import { match, normalize } from "@/ai/matching";
import { parseIssueText, type ParsedDraft } from "@/ai/text";
import { groqTextExtractor } from "@/ai/text/groq";
import { firstNote } from "@/ai/text/rules";
import { productInput } from "@/lib/inputs";
import { ar } from "@/lib/i18n";
import { company } from "@/lib/report-config";
import { confirmNote, issuedNoteById } from "../../notes";
import { loadAiContext } from "../../ai-catalog";
import { expandMatchedSets } from "@/lib/product-sets";
import { changeCatalog } from "../../catalog";
import { db, type Prisma } from "../../db";
import { log } from "../../log";
import type { Actor } from "../../permissions";
import { learnAlias } from "../../voice-alias";
import type { TelegramApi } from "../api";
import { botEnabled } from "../accounts";
import { sendNotePdf } from "../documents";
import { renderPreviewPng } from "../preview-image";
import { customerName, productName, reviewMessage } from "../preview";
import { loadTelegramSettings } from "../settings";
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

const openStates = ["NEEDS_INFO", "REVIEW"];
const reminderWindow = 60_000;

async function settings(
  tx: Prisma.TransactionClient,
): Promise<Settings & { enabled: boolean }> {
  const value = await loadTelegramSettings(tx);
  return {
    enabled: value.enabled,
    ttl: value.draftExpiryMinutes * 60_000,
    quantityThreshold: value.quantityWarningThreshold,
    duplicateWindow: value.duplicateWindowMinutes * 60_000,
    previewMode: value.previewMode,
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
  if (row && row.userId !== userId) return null;
  if (!row?.draftJson)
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
  photo = false,
) {
  try {
    if (photo) await api.editPhotoCaption(chatId, messageId, text);
    else await api.editMessageText(chatId, messageId, text, keyboard);
    return messageId;
  } catch (error) {
    if (!(error instanceof GrammyError) || error.error_code !== 400)
      throw error;
    if (error.description.includes("message is not modified")) return messageId;
    if (
      !/message to edit not found|message can't be edited|there is no text in the message to edit/i.test(
        error.description,
      )
    )
      throw error;
    return (await api.sendMessage(chatId, text, keyboard)).message_id;
  }
}

async function closePreview(
  api: TelegramApi,
  chatId: number,
  session: Session,
  messageId: number,
  text: string,
) {
  await edit(
    api,
    chatId,
    messageId,
    text,
    undefined,
    messageId === session.photoId,
  );
}

async function findDuplicate(
  tx: Prisma.TransactionClient,
  actor: Actor,
  chatId: number,
  draft: ParsedDraft,
  windowMs: number,
) {
  if (!draft.customer.id) return null;
  const confirmations = await tx.auditLog.findMany({
    where: {
      userId: actor.id,
      action: "confirm",
      entity: "IssueNote",
      createdAt: { gte: new Date(Date.now() - windowMs) },
      after: { path: ["telegramUserId"], equals: String(chatId) },
    },
    select: { entityId: true },
  });
  if (!confirmations.length) return null;
  const rows = await tx.issueNote.findMany({
    where: {
      id: { in: confirmations.map(({ entityId }) => entityId) },
      source: "TELEGRAM",
      status: "CONFIRMED",
      customerId: draft.customer.id,
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      number: true,
      lines: { select: { productId: true, quantity: true, remarks: true } },
    },
  });
  const signature = (
    lines: Pick<
      ParsedDraft["lines"][number],
      "productId" | "quantity" | "remarks"
    >[],
  ) =>
    lines
      .map(({ productId, quantity, remarks }) =>
        JSON.stringify([productId, quantity, remarks?.trim() || null]),
      )
      .sort()
      .join("|");
  const target = signature(draft.lines);
  return rows.find((row) => signature(row.lines) === target)?.number ?? null;
}

function draftResults(notes: ParsedDraft[]) {
  return notes.map((note) => ({
    customerId: note.customer.id,
    customer: customerName(note),
    lines: note.lines.map((line) => ({
      productId: line.productId,
      product: productName(line),
      quantity: line.quantity,
      remarks: line.remarks ?? null,
    })),
  }));
}

async function writeMetric(
  tx: Prisma.TransactionClient,
  chatId: number,
  userId: string,
  session: Session,
  previous: Session,
  event: Event,
) {
  if (!session.metricId || (session.receipt && session.notes.length === 1))
    return;
  const questions = session.askedQuestions.map(({ kind, phrase }) => ({
    kind,
    phrase,
  }));
  const finalResult = draftResults([...session.issuedDrafts, ...session.notes]);
  const changed =
    previous.metricId === session.metricId &&
    previous.notes.length > 0 &&
    session.notes.length > 0 &&
    JSON.stringify(
      draftResults([...previous.issuedDrafts, ...previous.notes]),
    ) !== JSON.stringify(finalResult);
  const data = {
    chatId,
    userId,
    status: session.state === "CONFIRMED" ? "CONFIRMED" : "OPEN",
    questionCount: questions.length,
    questions,
    ...(session.notes.length ? { finalResult } : {}),
    ...(changed ? { changed } : {}),
  };
  await tx.telegramDraftLog.upsert({
    where: { id: session.metricId },
    create: {
      id: session.metricId,
      originalMessage:
        session.parse?.target === "all" ? session.parse.text : null,
      ...data,
    },
    update: data,
  });
  if (event.type === "parsed") {
    await tx.$executeRaw`
      UPDATE "TelegramDraftLog"
      SET "changed" = "changed" OR COALESCE("firstGuess" <> "finalResult", false),
          "firstGuess" = COALESCE("firstGuess", ${JSON.stringify(draftResults(event.notes))}::jsonb)
      WHERE id = ${session.metricId} AND "originalMessage" IS NOT NULL
    `;
  }
}

async function closeMetric(
  tx: Prisma.TransactionClient,
  id: string,
  status: "CONFIRMED" | "CANCELLED",
  session: Session,
  noteId?: string,
) {
  const questions = session.askedQuestions.map(({ kind, phrase }) => ({
    kind,
    phrase,
  }));
  await tx.telegramDraftLog.updateMany({
    where: { id },
    data: {
      status,
      questionCount: questions.length,
      questions,
      ...(session.notes.length
        ? {
            finalResult: draftResults([
              ...session.issuedDrafts,
              ...session.notes,
            ]),
          }
        : {}),
      ...(noteId ? { confirmedNoteId: noteId } : {}),
    },
  });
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
    session = { ...session, edit: null };
    if (!session.receipt && !session.duplicateWarning) {
      const duplicate = await findDuplicate(
        tx,
        actor,
        chatId,
        session.notes[0],
        event.settings.duplicateWindow,
      );
      if (duplicate !== null) {
        session = {
          ...session,
          duplicateWarning: true,
          duplicateNote: duplicate,
          confirmCallback: callbackId,
          draftVersion: session.draftVersion + 1,
        };
        redraw = true;
        return;
      }
    }
    session = { ...session, confirmCallback: callbackId };
    const [draft, ...remaining] = session.notes;
    const metricId = session.metricId;
    const hash = createHash("sha256")
      .update(
        `telegram:${actor.id}:${chatId}:${session.messageId}:${session.draftVersion}`,
      )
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
            lines: draft.lines.map(
              ({ productId, quantity, remarks, sourceSetId, setGroupId }) => ({
                productId,
                quantity,
                remarks,
                sourceSetId,
                setGroupId,
              }),
            ),
          },
          checkpoint: async (issueTx, noteId) => {
            await save(issueTx, chatId, actor.id, {
              ...session,
              receipt: noteId,
            });
            if (metricId && !remaining.length)
              await closeMetric(
                issueTx,
                metricId,
                "CONFIRMED",
                session,
                noteId,
              );
          },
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
    const confirmedSession = session;
    session = {
      ...initialSession(session.draftVersion + 1),
      state: remaining.length ? "REVIEW" : "CONFIRMED",
      notes: remaining,
      metricId: remaining.length ? metricId : null,
      askedQuestions: remaining.length ? session.askedQuestions : [],
      issuedDrafts: remaining.length ? [...session.issuedDrafts, draft] : [],
      recent: session.recent,
      expiresAt: event.now + event.settings.ttl,
      originalMessageId: null,
    };
    log.info(
      {
        telegramChatId: chatId,
        userId: actor.id,
        noteId: receipt,
        updateId: event.id,
        remaining: remaining.length,
      },
      "telegram note confirmed",
    );
    const text = t.confirmed + "\n" + caption;
    if (confirmed !== null)
      await closePreview(api, chatId, confirmedSession, confirmed, text).catch(
        () => {
          log.warn(
            { updateId: event.id, userId: actor.id, noteId: receipt },
            "telegram confirmation preview update failed",
          );
        },
      );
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
          await closePreview(
            api,
            chatId,
            previous,
            action.messageId,
            action.text,
          );
          break;
        case "answer": {
          const values =
            process.env.GROQ_API_KEY && process.env.PARSE_MODEL
              ? await interpretAnswer(session, action.text).catch(async () => {
                  await api.sendMessage(chatId, t.simpleMode);
                  return [];
                })
              : [];
          await step({
            ...event,
            now: Date.now(),
            type: "resolutions",
            values: values.length ? values : directAnswer(session, action.text),
          });
          break;
        }
        case "reviewEdit": {
          const result = await reviewEdits(tx, session, action.text, () => {
            notice = t.simpleMode;
          });
          if (result) await step({ ...event, type: "reviewed", ...result });
          else {
            notice = notice ? notice + "\n" + t.editInvalid : t.editInvalid;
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
            displayName: action.question.phrase,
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
            product: { id, nameAr: fields.displayName },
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
  if (redraw && session.state === "REVIEW" && !session.receipt) {
    const { sets } = await loadAiContext(tx);
    let invalidSet = false;
    let changed = session.changed;
    const notes = session.notes.map((note, noteIndex) => {
      if (
        !note.lines.some((line) => line.productId && sets.has(line.productId))
      )
        return note;
      const rows = expandMatchedSets(
        note.lines.map((line, originalIndex) => ({ ...line, originalIndex })),
        sets,
        100,
      );
      invalidSet ||= rows.some((line) =>
        Boolean(line.productId && sets.has(line.productId)),
      );
      const changedLines: number[] = [];
      const lines = rows.map(({ originalIndex, ...line }, index) => {
        if (session.changed.includes(originalIndex)) changedLines.push(index);
        return line;
      });
      if (noteIndex === 0) changed = changedLines;
      return { ...note, lines };
    });
    session = { ...session, notes, changed };
    if (invalidSet)
      notice = [notice, ar.productSet.invalid].filter(Boolean).join("\n");
  }
  async function textPreview(
    text: string,
    keyboard: Parameters<TelegramApi["sendMessage"]>[2],
  ) {
    if (session.messageId === null)
      return (await api.sendMessage(chatId, text, keyboard)).message_id;
    if (session.messageId !== session.photoId)
      return edit(api, chatId, session.messageId, text, keyboard);
    const message = await api.sendMessage(chatId, text, keyboard);
    await api
      .editPhotoCaption(chatId, session.messageId, t.previewTitle)
      .catch(() => {});
    return message.message_id;
  }
  if (redraw && session.state === "NEEDS_INFO") {
    const pages = questionPages(session);
    const page = Math.min(session.page, pages.length - 1);
    const { text, keyboard } = pages[page];
    const body = notice ? notice + "\n\n" + text : text;
    const messageId = await textPreview(body, keyboard);
    session = { ...session, page, messageId };
  } else if (redraw && session.state === "REVIEW") {
    const preview = reviewMessage(
      session,
      event.now,
      event.settings.previewMode,
    );
    const text = notice ? notice + "\n\n" + preview.text : preview.text;
    const image =
      event.settings.previewMode === "image" &&
      !session.edit &&
      !session.duplicateWarning &&
      !session.receipt &&
      !notice;
    let messageId: number | undefined;
    if (image) {
      try {
        const caption =
          session.notes.length > 1
            ? t.previewTitle + "\n" + t.previewMore(session.notes.length - 1)
            : t.previewTitle;
        const config = await tx.setting.findUnique({
          where: { key: "company" },
        });
        const png = await renderPreviewPng(
          session.notes[0],
          event.now,
          company.safeParse(config?.value).data,
        );
        if (session.photoId !== null) {
          try {
            await api.editPhoto(
              chatId,
              session.photoId,
              png,
              preview.keyboard,
              caption,
            );
          } catch (error) {
            if (!(error instanceof GrammyError) || error.error_code !== 400)
              throw error;
            if (!error.description.includes("message is not modified"))
              session = { ...session, photoId: null };
          }
        }
        if (session.photoId === null) {
          const photo = await api.sendPhoto(
            chatId,
            png,
            preview.keyboard,
            caption,
          );
          session = { ...session, photoId: photo.message_id };
        }
        messageId = session.photoId ?? undefined;
        if (session.messageId !== null && session.messageId !== messageId)
          await edit(api, chatId, session.messageId, t.ready).catch(() => {});
      } catch {
        log.warn(
          { updateId: event.id, userId: actor.id },
          "telegram image preview failed",
        );
      }
    }
    messageId ??= await textPreview(text, preview.keyboard);
    session = { ...session, messageId };
  }
  if (previous.metricId && previous.metricId !== session.metricId) {
    if (session.state !== "CONFIRMED")
      await closeMetric(tx, previous.metricId, "CANCELLED", previous);
  }
  if (session.metricId)
    await writeMetric(tx, chatId, actor.id, session, previous, event);
  if (
    previous.state !== session.state ||
    previous.draftVersion !== session.draftVersion
  )
    log.info(
      {
        telegramChatId: chatId,
        userId: actor.id,
        updateId: event.id,
        event: event.type,
        from: previous.state,
        to: session.state,
        draftVersion: session.draftVersion,
      },
      "telegram state transition",
    );
  if (session !== previous) await save(tx, chatId, actor.id, session);
  return session.parse;
}

async function parseNotes(input: NonNullable<Session["parse"]>) {
  const { catalog, limits, sets, defaultCustomerFor } = await loadAiContext();
  const notes: ParsedDraft[] = [];
  const deadline = Date.now() + 10_000;
  let fallback = false;
  const smart = Boolean(process.env.GROQ_API_KEY && process.env.PARSE_MODEL);
  let text = input.text;
  do {
    const part = firstNote(text);
    const budget = deadline - Date.now();
    const extractor = budget > 0 && smart ? groqTextExtractor : undefined;
    if (smart && !extractor) fallback = true;
    const note = await parseIssueText(
      input.target === "append" ? part.text : text,
      {
        catalog,
        limits,
        extractor,
        timeoutMs: budget,
        onFallback: () => {
          fallback = true;
        },
      },
    );
    if (!note.customer.id && !note.customer.spokenText.trim()) {
      const fallback = defaultCustomerFor(note.lines);
      if (fallback) {
        const { id, nameAr } = fallback;
        note.customer = {
          id,
          spokenText: "",
          level: "GREEN",
          candidates: [{ id, nameAr, score: 1 }],
        };
      }
    }
    notes.push({ ...note, lines: expandMatchedSets(note.lines, sets, 100) });
    text = input.target === "append" ? part.remainingText : "";
  } while (text);
  if (fallback)
    log.warn(
      { updateId: input.updateId, target: input.target },
      "telegram parse used simple mode",
    );
  return { notes, fallback };
}

async function recentCustomers(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<Candidate[]> {
  // Offer the customers this keeper issues notes for most often.
  return tx.$queryRaw<Candidate[]>`
    SELECT c.id, c."nameAr"
    FROM "IssueNote" n JOIN "Customer" c ON c.id = n."customerId"
    WHERE n."createdById" = ${userId}
      AND n.status = 'CONFIRMED'
      AND c.active
    GROUP BY c.id
    ORDER BY count(*) DESC, c.id ASC
    LIMIT 4`;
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
        const config = await settings(tx);
        if (!config.enabled) return null;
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
            settings: config,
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
    const parsed = await parseNotes(parsing);
    await db.$transaction(
      async (tx) => {
        const current = await lockedSession(tx, chatId, userId);
        if (current?.session.parse?.updateId !== parsing.updateId) return;
        const config = await settings(tx);
        if (!config.enabled) return;
        await apply(tx, current.actor, chatId, api, current.session, {
          type: "parsed",
          id: parsing.updateId,
          now: Date.now(),
          settings: config,
          notes: parsed.notes,
          recent: await recentCustomers(tx, userId),
          fallback: parsed.fallback,
        });
        await markProcessed(tx, parsing.updateId);
      },
      { timeout: 210_000 },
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

// A failed parse must not leave the chat stuck in PARSING and block its FIFO.
export async function recoverPendingUpdate(chatId: number, updateId: number) {
  await db.$transaction(async (tx) => {
    const row = await tx.telegramSession.findUnique({
      where: { chatId },
      select: { userId: true },
    });
    if (!row) return;
    const current = await lockedSession(tx, chatId, row.userId);
    if (current?.session.parse?.updateId !== updateId) return;
    const { session: data } = current;
    if (!data.notes.length && data.metricId)
      await closeMetric(tx, data.metricId, "CANCELLED", data);
    const session: Session = {
      ...data,
      parse: null,
      metricId: data.notes.length ? data.metricId : null,
      state: data.questions.length
        ? "NEEDS_INFO"
        : data.notes.length
          ? "REVIEW"
          : "IDLE",
    };
    await save(tx, chatId, row.userId, session);
    log.warn(
      { telegramChatId: chatId, updateId, userId: row.userId },
      "telegram pending parse recovered",
    );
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
    } catch (error) {
      log.warn(
        {
          userId,
          telegramChatId: String(chatId),
          errorType: error instanceof Error ? error.name : "Unknown",
        },
        "telegram session timer failed",
      );
    }
  }
}
