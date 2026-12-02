import { randomUUID } from "node:crypto";
import { ar } from "@/lib/i18n";
import { firstNote, looksLikeIssueNote } from "@/ai/text/rules";
import { productInput } from "@/lib/inputs";
import { draftPrompt, questionPages } from "./messages";
import {
  editFields,
  initialSession,
  type Action,
  type Candidate,
  type Event,
  type Question,
  type Resolution,
  type Session,
  type Transition,
} from "./model";

const t = ar.telegram;
const reply = (text: string): Action => ({ type: "reply", text });
const render: Action = { type: "render" };
const minute = 60_000;

function close(session: Session, text: string): Action[] {
  return session.messageId === null
    ? [reply(text)]
    : [{ type: "close", messageId: session.messageId, text }];
}

function start(
  session: Session,
  event: Event,
  text: string,
  target: NonNullable<Session["parse"]>["target"],
): Transition {
  const fresh =
    target === "all" ? initialSession(session.draftVersion + 1) : session;
  const origin =
    event.type === "text" ? event.messageId : session.prompt?.messageId;
  return {
    session: {
      ...fresh,
      ...(target === "all" && {
        originalMessageId: origin ?? null,
        messageId:
          event.type === "text" && event.edited ? session.messageId : null,
        photoId:
          event.type === "text" && event.edited ? session.photoId : null,
        metricId:
          event.type === "text" && event.edited && session.metricId
            ? session.metricId
            : randomUUID(),
        askedQuestions: event.type === "text" && event.edited
          ? session.askedQuestions
          : [],
      }),
      state: "PARSING",
      parse: { updateId: event.id, text, target },
      prompt: null,
    },
    actions: [{ type: "parse" }],
  };
}

function questionId(
  event: Event,
  kind: Question["kind"],
  note: number,
  line: number | null,
) {
  return `${event.id.toString(36)}.${kind}.${note.toString(36)}.${line?.toString(36) ?? "x"}`;
}

function questionsFor(
  session: Session,
  index: number,
  recent: Candidate[],
  event: Event,
) {
  const note = session.notes[index];
  const result: Question[] = [];
  const ask = (
    kind: Question["kind"],
    phrase = "",
    line: number | null = null,
    choices: Candidate[] = [],
  ) =>
    result.push({
      id: questionId(event, kind, index, line),
      kind,
      note: index,
      line,
      phrase,
      choices,
      search: false,
    });
  if (!note.customer.id || note.customer.level !== "GREEN") {
    const candidates = note.customer.spokenText
      ? note.customer.candidates.filter((candidate) => candidate.score > 0)
      : [];
    const choices = [
      ...new Map([...recent, ...candidates].map((c) => [c.id, c])).values(),
    ];
    ask("customer", note.customer.spokenText, null, choices);
  }
  for (const [i, line] of note.lines.entries()) {
    if (!line.productId || line.level !== "GREEN")
      ask("product", line.spokenText, i, line.candidates);
    if (!line.quantity || line.quantity < 0)
      ask("quantity", line.spokenText, i);
    else if (line.quantity > event.settings.quantityThreshold)
      ask("unusual", line.spokenText, i);
  }
  if (!note.lines.length) ask("items");
  if (note.flags.multipleNotesDetected) ask("split");
  return result;
}

function ready(session: Session): Transition {
  if (session.parse) return { session, actions: [] };
  const state = session.questions.length ? "NEEDS_INFO" : "REVIEW";
  const known = new Set(session.askedQuestions.map((item) => item.id));
  const askedQuestions = [
    ...session.askedQuestions,
    ...session.questions
      .filter((item) => !known.has(item.id))
      .map(({ id, kind, phrase }) => ({ id, kind, phrase })),
  ].slice(-200);
  return {
    session: {
      ...session,
      state,
      askedQuestions,
      duplicateWarning: false,
      duplicateNote: null,
    },
    actions: [render],
  };
}

function changeQuestion(session: Session, q: Question, next?: Question) {
  const questions = next
    ? session.questions.map((item) => (item.id === q.id ? next : item))
    : session.questions.filter((item) => item.id !== q.id);
  return { ...session, questions };
}

function applyCandidate(
  session: Session,
  q: Question,
  candidate: Candidate,
): Transition {
  const note = structuredClone(session.notes[q.note]);
  const first = q.line === null ? undefined : note.lines[q.line].candidates[0];
  const line = q.line === null ? undefined : note.lines[q.line];
  const wasRed = line?.level === "RED";
  if (line) {
    line.productId = candidate.id;
    line.level = "GREEN";
    if (!line.candidates.some(({ id }) => id === candidate.id))
      line.candidates = [
        { ...candidate, score: 1 },
        ...line.candidates.slice(0, 2),
      ];
  } else {
    note.customer.id = candidate.id;
    note.customer.level = "GREEN";
    if (!note.customer.candidates.some(({ id }) => id === candidate.id))
      note.customer.candidates = [
        { ...candidate, score: 1 },
        ...note.customer.candidates.slice(0, 2),
      ];
  }
  note.flags.unknownWordsDetected =
    Boolean(note.customer.spokenText && !note.customer.id) ||
    note.lines.some((item) => !item.productId);
  const applied = {
    ...changeQuestion(session, q),
    notes: session.notes.map((item, i) => (i === q.note ? note : item)),
  };
  const result = ready(applied);
  // Learn only explicit corrections: a different candidate for a YELLOW line,
  // or any candidate the keeper picks for a RED (unknown) line.
  if (
    q.kind === "product" &&
    (wasRed || (first && first.id !== candidate.id)) &&
    line?.spokenText
  )
    result.actions.push({
      type: "alias",
      productId: candidate.id,
      phrase: line.spokenText,
    });
  return result;
}

function resolve(
  session: Session,
  value: Resolution,
  event: Event,
): Transition {
  const q = session.questions.find((item) => item.id === value.questionId);
  const unchanged = { session, actions: [] };
  if (!q) return unchanged;
  const note = session.notes[q.note];
  const line = q.line === null ? undefined : note.lines[q.line];
  const change = (kind: Question["kind"], changes: Partial<Question> = {}) =>
    ready(
      changeQuestion(session, q, {
        ...q,
        ...changes,
        kind,
        id: questionId(event, kind, q.note, q.line),
      }),
    );

  switch (value.action) {
    case "pick": {
      if (q.kind !== "customer" && q.kind !== "product") break;
      if (q.kind === "product" && line?.level === "RED" && !q.search) break;
      const candidate = q.choices[(value.choice ?? 0) - 1];
      if (candidate) return applyCandidate(session, q, candidate);
      break;
    }
    case "lookup":
      if (q.kind !== "product" && q.kind !== "customer" && q.kind !== "name")
        break;
      if (value.text)
        return {
          session,
          actions: [{ type: "lookup", question: q, text: value.text }],
        };
      return change(q.kind === "name" ? "product" : q.kind, {
        search: true,
        choices: q.kind === "customer" ? q.choices : [],
      });
    case "new":
      if (q.kind === "product")
        return change("name", { phrase: line!.spokenText, choices: [] });
      break;
    case "rename":
      if (
        q.kind === "name" &&
        value.text &&
        productInput.shape.nameAr.safeParse(value.text).success
      )
        return change("name", { phrase: value.text });
      break;
    case "quantity":
      if (
        (q.kind === "quantity" || q.kind === "unusual") &&
        value.quantity &&
        line
      ) {
        const updated = session.notes.map((item, index) =>
          index === q.note
            ? {
                ...item,
                lines: item.lines.map((entry, index) =>
                  index === q.line
                    ? { ...entry, quantity: value.quantity }
                    : entry,
                ),
              }
            : item,
        );
        const next =
          value.quantity > event.settings.quantityThreshold
            ? {
                ...q,
                kind: "unusual" as const,
                id: questionId(event, "unusual", q.note, q.line),
              }
            : undefined;
        return ready({ ...changeQuestion(session, q, next), notes: updated });
      }
      break;
    case "keep":
      if (q.kind === "unusual") return ready(changeQuestion(session, q));
      if (
        q.kind === "name" &&
        productInput.shape.nameAr.safeParse(q.phrase).success
      )
        return { session, actions: [{ type: "create", question: q }] };
      if (q.kind === "name") return { session, actions: [reply(t.clarify)] };
      break;
    case "split":
    case "first":
      if (q.kind === "split") {
        const { text, remainingText } = firstNote(note.originalText);
        const next = changeQuestion(session, q);
        next.notes = next.notes.map((item, index) =>
          q.note === index
            ? {
                ...item,
                originalText: text,
                flags: { ...item.flags, multipleNotesDetected: false },
              }
            : item,
        );
        return value.action === "split" && remainingText
          ? start(next, event, remainingText, "append")
          : ready(next);
      }
      break;
    case "items":
      if (q.kind === "items" && value.text)
        return start(
          session,
          event,
          (firstNote(note.originalText).text + "\n" + value.text).slice(
            0,
            4096,
          ),
          q.note,
        );
      break;
  }
  return unchanged;
}

const buttonActions = {
  o: "lookup",
  n: "new",
  k: "keep",
  s: "split",
  f: "first",
} as const;

function button(session: Session, data: string, event: Event): Transition {
  const [type, version, id, option, extra] = data.split(":");
  const unchanged = { session, actions: [] };
  if (version !== String(session.draftVersion) || extra || !id)
    return unchanged;
  if (type === "r")
    return event.type === "button" && event.messageId === session.messageId
      ? reviewButton(session, id, option, event)
      : unchanged;
  if (type === "d" && String(session.prompt?.id) === id && session.prompt) {
    if (option === "k")
      return {
        session: { ...session, prompt: null },
        actions: [reply(t.keepSelected)],
      };
    if (option === "n") {
      const next = session.prompt.text
        ? start(session, event, session.prompt.text, "all")
        : { session: initialSession(session.draftVersion + 1), actions: [] };
      next.actions.unshift(...close(session, t.newReady));
      return next;
    }
  }
  if (event.type === "button" && event.messageId !== session.messageId)
    return unchanged;
  if (
    type === "p" &&
    !option &&
    /^\d+$/.test(id) &&
    questionPages(session)[Number(id)]
  )
    return { session: { ...session, page: Number(id) }, actions: [render] };
  if (type !== "q" || !option) return unchanged;
  const question = session.questions.find((q) => q.id === id);
  if (!question) return unchanged;
  if (option === "a" && question.kind === "customer")
    return { session, actions: [reply(t.customerAdmin)] };
  const action = /^\d+$/.test(option)
    ? "pick"
    : Object.hasOwn(buttonActions, option)
      ? buttonActions[option as keyof typeof buttonActions]
      : undefined;
  return action
    ? resolve(
        session,
        {
          questionId: id,
          action,
          choice: Number(option) || null,
          quantity: null,
          text: null,
        },
        event,
      )
    : unchanged;
}

function recordEdit(
  session: Session,
  event: Extract<Event, { type: "reviewed" }>,
) {
  const previous = session.notes[0];
  const updated = {
    ...session,
    notes: [event.note, ...session.notes.slice(1)],
    history: [
      ...session.history.slice(-9),
      { note: previous, changed: session.changed, removed: session.removed },
    ],
    changed: event.changed,
    removed: event.removed,
    draftVersion: session.draftVersion + 1,
    confirmCallback: null,
    edit: null,
    page: 0,
  };
  updated.questions = [
    ...session.questions.filter((q) => q.note !== 0),
    ...questionsFor(updated, 0, updated.recent, event).filter(
      (q) => q.kind !== "unusual" || event.quantityChanges.includes(q.line!),
    ),
  ];
  return ready(updated);
}

function reviewButton(
  session: Session,
  action: string,
  option: string | undefined,
  event: Event,
): Transition {
  const unchanged = { session, actions: [] };
  if (event.type !== "button") return unchanged;
  if (
    action === "undo" &&
    !option &&
    !session.receipt &&
    (session.state === "REVIEW" || session.state === "NEEDS_INFO")
  ) {
    const before = session.history.at(-1);
    if (before)
      return ready({
        ...session,
        notes: [before.note, ...session.notes.slice(1)],
        history: session.history.slice(0, -1),
        changed: before.changed,
        removed: before.removed,
        questions: session.questions.filter((q) => q.note !== 0),
        draftVersion: session.draftVersion + 1,
        confirmCallback: null,
        edit: null,
        page: 0,
      });
  }
  if (session.state !== "REVIEW") return unchanged;
  if (
    action === "confirm" &&
    !option &&
    !session.edit &&
    (!session.duplicateWarning || session.receipt) &&
    event.callbackId &&
    session.confirmCallback !== event.callbackId
  )
    return {
      session,
      actions: [{ type: "confirm", callbackId: event.callbackId }],
    };
  if (
    action === "confirmDuplicate" &&
    !option &&
    !session.edit &&
    session.duplicateWarning &&
    event.callbackId &&
    session.confirmCallback !== event.callbackId
  )
    return {
      session,
      actions: [{ type: "confirm", callbackId: event.callbackId }],
    };
  if (session.receipt) return unchanged;
  if (action === "cancel" && !option)
    return handle(session, { ...event, type: "cancel" });
  if (action === "back" && !option) return ready({ ...session, edit: null });
  if (action === "recent" && option && session.edit?.field === "customer") {
    const recent = session.recent[Number(option)];
    if (!recent || !/^\d+$/u.test(option)) return unchanged;
    const note = structuredClone(session.notes[0]);
    note.customer = {
      id: recent.id,
      spokenText: recent.nameAr,
      level: "GREEN",
      candidates: [{ ...recent, score: 1 }],
    };
    return recordEdit(session, {
      ...event,
      type: "reviewed",
      changed: [],
      removed: false,
      quantityChanges: [],
      note,
    });
  }
  const line = option && /^\d{1,2}$/u.test(option) ? Number(option) : 0;
  if ((option && !/^\d{1,2}$/u.test(option)) || !session.notes[0].lines[line])
    return unchanged;
  if (action === "delete" && option)
    return recordEdit(session, {
      ...event,
      type: "reviewed",
      changed: [],
      removed: true,
      quantityChanges: [],
      note: {
        ...session.notes[0],
        lines: session.notes[0].lines.filter((_, i) => i !== line),
      },
    });
  if (
    action === "menu" ||
    action === "line" ||
    editFields.some((field) => field === action)
  )
    return ready({
      ...session,
      edit: { field: action as NonNullable<Session["edit"]>["field"], line },
    });
  return unchanged;
}

function handle(session: Session, event: Event): Transition {
  const unchanged = { session, actions: [] };
  const open =
    session.state === "NEEDS_INFO" ||
    session.state === "REVIEW" ||
    session.state === "PARSING";
  if (session.receipt && session.state === "REVIEW" && event.type !== "button")
    return event.type === "tick"
      ? unchanged
      : { session, actions: [reply(t.deliveryFailed)] };
  if (event.type === "text" && event.edited)
    return (session.state === "REVIEW" || session.state === "NEEDS_INFO") &&
      event.messageId &&
      event.messageId === session.originalMessageId
      ? start(session, event, event.text, "all")
      : unchanged;
  if (event.type === "cancel")
    return {
      session: {
        ...initialSession(session.draftVersion + 1),
        state: "CANCELLED",
      },
      actions: close(session, t.cancel),
    };
  if (
    event.type === "new" ||
    (event.type === "text" &&
      open &&
      !session.edit &&
      looksLikeIssueNote(event.text))
  ) {
    if (!open) return { session, actions: [reply(t.newReady)] };
    const next = {
      ...session,
      prompt: {
        id: event.id,
        text: event.type === "text" ? event.text : null,
        ...(event.type === "text" && event.messageId
          ? { messageId: event.messageId }
          : {}),
      },
    };
    return { session: next, actions: [draftPrompt(next)] };
  }
  if (event.type === "button") return button(session, event.data, event);
  if (event.type === "text") {
    if (!open) return start(session, event, event.text, "all");
    return {
      session,
      actions: [
        session.questions.length
          ? { type: "answer", text: event.text }
          : { type: "reviewEdit", text: event.text },
      ],
    };
  }
  if (event.type === "reviewed") return recordEdit(session, event);
  if (event.type === "parsed" && session.parse) {
    const target = session.parse.target;
    let next = { ...session, parse: null, recent: event.recent };
    if (target === "append") {
      next = { ...next, notes: [...session.notes, ...event.notes] };
      next.questions = [
        ...session.questions,
        ...event.notes.flatMap((_, i) =>
          questionsFor(next, session.notes.length + i, event.recent, event),
        ),
      ];
    } else if (target === "all") {
      next.notes = event.notes;
      next.questions = event.notes.flatMap((_, i) =>
        questionsFor(next, i, event.recent, event),
      );
    } else {
      const parsed = event.notes[0];
      const previous = session.notes[target];
      next.notes = session.notes.map((note, i) =>
        i === target
          ? {
              ...parsed,
              customer:
                previous.customer.level === "GREEN"
                  ? previous.customer
                  : parsed.customer,
            }
          : note,
      );
      next.questions = [
        ...session.questions.filter((q) => q.note !== target),
        ...questionsFor(next, target, event.recent, event),
      ].sort((a, b) => a.note - b.note);
    }
    const result = ready(next);
    if (event.fallback)
      result.actions.unshift({ type: "reply", text: t.simpleMode });
    return result;
  }
  if (event.type === "resolutions") {
    let next: Transition = unchanged;
    const used = new Set<string>();
    for (const value of event.values) {
      if (used.has(value.questionId)) continue;
      used.add(value.questionId);
      const applied = resolve(next.session, value, event);
      next = {
        session: applied.session,
        actions: [...next.actions, ...applied.actions],
      };
    }
    return next.actions.length
      ? next
      : { session, actions: [reply(t.clarify)] };
  }
  if (event.type === "matched") {
    const q = session.questions.find((item) => item.id === event.questionId);
    if (!q) return unchanged;
    if (event.exact && event.matches.length === 1)
      return applyCandidate(session, q, event.matches[0]);
    if (event.matches.length)
      return ready(
        changeQuestion(session, q, {
          ...q,
          kind: q.kind === "name" ? "product" : q.kind,
          search: true,
          choices:
            q.kind === "customer"
              ? [
                  ...new Map(
                    [...session.recent, ...event.matches].map((c) => [c.id, c]),
                  ).values(),
                ]
              : event.matches,
          id: questionId(
            event,
            q.kind === "name" ? "product" : q.kind,
            q.note,
            q.line,
          ),
        }),
      );
    return {
      session,
      actions: [
        reply(
          q.kind === "customer"
            ? t.customerUnknown(event.phrase.slice(0, 56))
            : t.clarify,
        ),
      ],
    };
  }
  if (event.type === "created") {
    const q = session.questions.find(
      (item) => item.id === event.questionId && item.kind === "name",
    );
    return q ? applyCandidate(session, q, event.product) : unchanged;
  }
  return unchanged;
}

export function transition(session: Session, event: Event): Transition {
  if (
    (session.state === "REVIEW" || session.state === "NEEDS_INFO") &&
    !session.receipt
  ) {
    if (event.now >= session.expiresAt) {
      const expired = {
        ...initialSession(session.draftVersion + 1),
        state: "CANCELLED" as const,
      };
      const actions = close(session, t.expired);
      if (
        event.type === "new" ||
        (event.type === "text" && looksLikeIssueNote(event.text))
      ) {
        const next = transition(expired, event);
        return {
          session: next.session,
          actions: [...actions, ...next.actions],
        };
      }
      if (event.type !== "cancel") return { session: expired, actions };
    } else if (
      event.type === "tick" &&
      !session.reminded &&
      session.expiresAt - event.now <= Math.min(minute, event.settings.ttl / 2)
    ) {
      return {
        session: { ...session, reminded: true },
        actions: [reply(t.expiring)],
      };
    }
  }
  const next = handle(session, event);
  const receivedText =
    event.type === "text" && next.session.state !== "PARSING";
  if (
    (!receivedText && next.session === session) ||
    next.session.state === "CANCELLED" ||
    next.session.state === "IDLE"
  )
    return next;
  return {
    ...next,
    session: {
      ...next.session,
      expiresAt: event.now + event.settings.ttl,
      reminded: false,
    },
  };
}

export { questionPages };
