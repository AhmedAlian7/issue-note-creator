import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { ar } from "@/lib/i18n";
import { db } from "@/server/db";
import {
  draftData,
  question,
  type Resolution,
  type Session,
} from "@/server/telegram/engine/model";
import { sweepSessions } from "@/server/telegram/engine/worker";
import { normalize } from "@/ai/matching";
import { parseIssueText } from "@/ai/text";
import {
  openQueue,
  startConsumer,
  acceptUpdate,
} from "@/server/telegram/queue";
import { conversation } from "../fakes/telegram-conversation";
import { catalog } from "../fixtures/telegram/catalog";
import { fixtures } from "../fixtures/telegram/cases";

const mock = vi.hoisted(() => ({
  answer: vi.fn(),
  extract: vi.fn(),
}));
vi.mock("@/ai/text/groq", () => ({
  groqTextExtractor: { extract: mock.extract },
}));
vi.mock("pg-boss", async (importOriginal) => {
  const original = await importOriginal<typeof import("pg-boss")>();
  // The foundation tests also start a worker in the same test database.
  return {
    ...original,
    PgBoss: class extends original.PgBoss {
      constructor(options: import("pg-boss").ConstructorOptions) {
        super({ ...options, schema: "pgboss_conversation_test" });
      }
    },
  };
});
vi.mock("@/server/telegram/accounts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/telegram/accounts")>()),
  botEnabled: async () => true,
}));
vi.mock("@/server/telegram/engine/answers", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/server/telegram/engine/answers")
  >()),
  interpretAnswer: mock.answer,
}));

const t = ar.telegram;
const sample = fixtures[0].text;
const ids = Object.fromEntries(
  [...catalog.customers, ...catalog.products].map((item) => [
    item.id,
    randomUUID(),
  ]),
);
let nextChatId = 70_000;
const mockNote = (session: { draftJson: unknown }) =>
  draftData.parse(session.draftJson).notes;
const questions = (session: { pendingQuestions: unknown }) =>
  question.array().parse(session.pendingQuestions);
const fixtureText = (name: string) =>
  fixtures.find((fixture) => fixture.name === name)!.text;

beforeAll(async () => {
  vi.stubEnv("GROQ_API_KEY", "fake");
  vi.stubEnv("PARSE_MODEL", "fixture");
  mock.extract.mockRejectedValue(new Error("Use T2 rules"));
  mock.answer.mockResolvedValue([]);
  await db.customer.createMany({
    data: catalog.customers.map((row) => ({ ...row, id: ids[row.id] })),
  });
  await db.product.createMany({
    data: catalog.products
      .filter((row) => row.id !== "tokyo")
      .map((row) => ({ ...row, id: ids[row.id] })),
  });
});
afterAll(() => vi.unstubAllEnvs());

async function linked() {
  const id = randomUUID();
  const chatId = nextChatId++;
  await db.user.create({
    data: {
      id,
      name: "أمين التجربة",
      username: id,
      role: "KEEPER",
      telegramLink: { create: { telegramUserId: chatId, chatId } },
    },
  });
  return { ...conversation(chatId), id, chatId };
}

it("asks one numbered message for the T2 example with missing and uncertain details, then edits the same message", async () => {
  const chat = await linked();
  const original = sample
    .replace("مينون 2 ثلاثيه قشره", "زبون مجهول 101 ثلاثيه قشره")
    .replace("2ثنائيه قشره", "ثنائيه قشره")
    .replace("4 ثلاثيه سدني", "0 ثلاثيه سدني")
    .replace("7 كرسي طوكيو", "7 كرسي طوكيو لفندق الكارما");
  const input = original + "\nإذن قصر الأناقة 2 ثلاثيه جولد";
  // Disagree with the best match on the first line so T2 classifies it YELLOW.
  mock.extract.mockImplementationOnce(
    async (
      _text: string,
      _catalog: unknown,
      options: { hints: (typeof fixtures)[0]["response"] },
    ) => ({
      draft: {
        ...options.hints,
        lines: options.hints.lines.map((line, i) =>
          i === 0 ? { ...line, productId: ids["shell-leather"] } : line,
        ),
      },
    }),
  );
  await chat.send(input);
  const pending = await chat.session();
  expect(pending.state).toBe("NEEDS_INFO");
  expect(questions(pending).map((q) => q.kind)).toEqual([
    "customer",
    "product",
    "unusual",
    "quantity",
    "quantity",
    "product",
    "split",
  ]);
  expect(chat.api.messages).toHaveLength(1);
  expect(chat.api.messages[0].text).toContain("٧)");
  expect(chat.api.messages[0].text).not.toContain("فندق الكارما");
  const inline = chat.api.messages[0].keyboard!.flat();
  expect(
    inline.every((button) => Buffer.byteLength(button.callback_data) < 64),
  ).toBe(true);
  const yellow = chat.button("ثلاثية قشرة جلد");
  await chat.press(yellow);
  expect(chat.api.messages).toHaveLength(1);
  expect(chat.api.messages[0].text).not.toContain(
    t.productUnsure("ثلاثيه قشره"),
  );
  const version = (await chat.session()).draftVersion;
  await chat.press(yellow);
  expect(chat.api.messages).toHaveLength(1);
  expect((await chat.session()).draftVersion).toBe(version);
  expect(
    await db.auditLog.count({
      where: { userId: chat.id, action: "voice.alias" },
    }),
  ).toBe(1);
  expect(
    (
      await db.product.findUniqueOrThrow({
        where: { id: ids["shell-leather"] },
      })
    ).aliases,
  ).toContain(normalize("ثلاثيه قشره"));

  mock.answer.mockImplementationOnce(async (session: Session, text: string) => {
    expect(text).toBe("العميل مينون والثنائية ٢ والثلاثية ٤");
    return session.questions.flatMap<Resolution>((q) => {
      const base = {
        questionId: q.id,
        choice: null,
        quantity: null,
        text: null,
      };
      if (q.kind === "customer")
        return [{ ...base, action: "lookup", text: "مينون" }];
      if (q.kind === "quantity")
        return [
          { ...base, action: "quantity", quantity: q.line === 1 ? 2 : 4 },
        ];
      return [];
    });
  });
  await chat.send("العميل مينون والثنائية ٢ والثلاثية ٤");
  expect(questions(await chat.session()).map((q) => q.kind)).toEqual([
    "unusual",
    "product",
    "split",
  ]);
  await chat.press(chat.button(t.confirmQuantity));
  await chat.press(chat.button(t.firstOnly));
  expect(questions(await chat.session()).map((q) => q.kind)).toEqual([
    "product",
  ]);
  await chat.press(chat.button(t.addProduct));
  expect(chat.api.messages[0].text).toContain(t.confirmName("كرسي طوكيو"));
  await chat.send("كرسي طوكيو مبطن");
  expect(chat.api.messages[0].text).toContain(t.confirmName("كرسي طوكيو مبطن"));
  const create = chat.button(t.confirmProduct);
  expect(await db.product.count({ where: { nameAr: "كرسي طوكيو مبطن" } })).toBe(
    0,
  );
  await chat.press(create);
  await chat.press(create);
  const created = await db.product.findMany({
    where: { nameAr: "كرسي طوكيو مبطن" },
  });
  expect(created).toHaveLength(1);
  expect(created[0]).toMatchObject({
    createdByKeeper: true,
    needsReview: true,
  });
  const review = await chat.session();
  expect(review.state).toBe("REVIEW");
  expect(mockNote(review)[0].lines[4]).toMatchObject({
    productId: created[0].id,
    remarks: "لفندق الكارما",
  });
  expect(chat.api.messages[0]).toMatchObject({
    text: t.ready,
    keyboard: undefined,
  });
  expect(
    await db.auditLog.count({
      where: { userId: chat.id, entityId: created[0].id, action: "create" },
    }),
  ).toBe(1);
  expect(await db.issueNote.count({ where: { createdById: chat.id } })).toBe(0);
}, 30000);

it("offers recent customers for a missing or unknown customer and keeps unknown customers out of the catalog", async () => {
  const chat = await linked();
  await db.issueNote.create({
    data: {
      customerId: ids.palace,
      createdById: chat.id,
      date: new Date(),
      number: 72643,
      status: "CONFIRMED",
    },
  });
  await chat.send("اذن زبون خارج السجل 3 ثنائيه سيدني");
  expect(chat.api.messages[0].text).toContain(
    t.customerUnknown("زبون خارج السجل"),
  );
  const keyboard = chat.api.messages[0].keyboard;
  await chat.press(chat.button(t.askAdmin, keyboard));
  expect(chat.api.messages.at(-1)?.text).toBe(t.customerAdmin);
  await chat.press(chat.button(t.otherCustomer, keyboard));
  await chat.send("اسم مجهول جديد");
  expect(await db.customer.count({ where: { nameAr: "اسم مجهول جديد" } })).toBe(
    0,
  );
  expect((await chat.session()).state).toBe("NEEDS_INFO");
  await chat.press(chat.button("قصر الأناقة", chat.api.messages[0].keyboard));
  expect(mockNote(await chat.session())[0].customer.id).toBe(ids.palace);

  const missing = await linked();
  await missing.send("3 ثنائيه سيدني");
  expect(missing.api.messages[0].text).toContain(t.customerMissing);
  await missing.send("مينون");
  expect((await missing.session()).state).toBe("REVIEW");
});

it("clarifies an unmapped answer and asks only the new large-quantity question after a typed answer", async () => {
  const chat = await linked();
  await chat.send("اذن مينون\nثنائية سيدني");
  await chat.send("مش عارف");
  expect(chat.api.messages.at(-1)?.text).toBe(t.clarify);
  await chat.send("١٠١");
  expect(questions(await chat.session())[0].kind).toBe("unusual");
  await chat.press(
    chat.button(t.confirmQuantity, chat.api.messages[0].keyboard),
  );
  expect((await chat.session()).state).toBe("REVIEW");
});

it("splits all notes and asks only the newly discovered questions in the original message", async () => {
  const chat = await linked();
  await chat.send(
    "اذن مينون 3 ثنائيه سيدني\nإذن قصر الأناقة 2 ثلاثيه جولد\nاذن مينون\nثنائيه سيدني",
  );
  await chat.press(chat.button(t.split));
  expect(chat.api.messages).toHaveLength(1);
  expect(questions(await chat.session()).map((q) => [q.kind, q.note])).toEqual([
    ["quantity", 2],
  ]);
  await chat.send("3");
  expect((await chat.session()).state).toBe("REVIEW");
  expect(
    mockNote(await chat.session()).map((note) => note.customer.id),
  ).toEqual([ids.menon, ids.palace, ids.menon]);
  expect(chat.api.messages[0].text).toBe(t.splitReady);
});

it("honors draft expiry and quantity Settings and issues one reminder", async () => {
  const chat = await linked();
  await db.setting.createMany({
    data: [
      { key: "telegram.draftExpiryMinutes", value: 2 },
      { key: "telegram.quantityWarningThreshold", value: 3 },
    ],
  });
  try {
    await chat.send("اذن مينون 4 ثنائيه سيدني");
    expect(questions(await chat.session())[0].kind).toBe("unusual");
    expect(
      (await chat.session()).expiresAt.getTime() - Date.now(),
    ).toBeGreaterThan(115_000);
    await db.telegramSession.update({
      where: { chatId: chat.chatId },
      data: { expiresAt: new Date(Date.now() + 30_000) },
    });
    await sweepSessions(chat.api);
    await sweepSessions(chat.api);
    expect(
      chat.api.messages.filter((message) => message.text === t.expiring),
    ).toHaveLength(1);
    const old = chat.button(t.confirmQuantity, chat.api.messages[0].keyboard);
    await db.telegramSession.update({
      where: { chatId: chat.chatId },
      data: { expiresAt: new Date(0) },
    });
    await sweepSessions(chat.api);
    await chat.press(old);
    expect((await chat.session()).state).toBe("CANCELLED");
    expect(mockNote(await chat.session())).toEqual([]);
    expect(chat.api.messages[0].text).toBe(t.expired);
  } finally {
    await db.setting.deleteMany({
      where: {
        key: {
          in: [
            "telegram.draftExpiryMinutes",
            "telegram.quantityWarningThreshold",
          ],
        },
      },
    });
  }
});

it("keeps or replaces an open draft by button and supports /new and /cancel", async () => {
  const chat = await linked();
  await chat.send("اذن مينون 3 ثنائيه سيدني");
  await chat.send("اذن قصر الأناقة 2 ثلاثيه جولد");
  expect(chat.api.messages.at(-1)?.text).toBe(t.incomingPrompt);
  await chat.press(chat.button(t.keepDraft));
  expect(mockNote(await chat.session())[0].customer.id).toBe(ids.menon);
  await chat.send("اذن قصر الأناقة 2 ثلاثيه جولد");
  await chat.press(chat.button(t.replaceDraft));
  expect(mockNote(await chat.session())[0].customer.id).toBe(ids.palace);
  await chat.send("/new");
  expect(mockNote(await chat.session())).toHaveLength(1);
  await chat.press(chat.button(t.replaceDraft));
  expect((await chat.session()).state).toBe("IDLE");
  await chat.send(fixtureText("unknown product"));
  await chat.send("/cancel");
  expect((await chat.session()).state).toBe("CANCELLED");
  expect(chat.api.messages.at(-1)?.text).toBe(t.cancel);
});

it("queues messages while PARSING and processes them in order", async () => {
  const chat = await linked();
  const boss = await openQueue(true);
  let resume!: () => void;
  let started!: () => void;
  const parsing = new Promise<void>((resolve) => {
    started = resolve;
  });
  const gate = new Promise<void>((resolve) => {
    resume = resolve;
  });
  mock.extract.mockImplementationOnce(async () => {
    started();
    await gate;
    throw new Error("Use T2 rules");
  });
  try {
    await startConsumer(boss, chat.api);
    const first = chat.textUpdate("اذن مينون\nثنائيه سيدني");
    const second = chat.textUpdate("3");
    const third = chat.textUpdate("/cancel");
    await acceptUpdate(first, boss);
    await parsing;
    expect((await chat.session()).state).toBe("PARSING");
    await acceptUpdate(second, boss);
    await acceptUpdate(third, boss);
    expect((await chat.session()).state).toBe("PARSING");
    resume();
    await vi.waitFor(
      async () => expect((await chat.session()).state).toBe("CANCELLED"),
      { timeout: 10000 },
    );
    expect(chat.api.messages.map((message) => message.text)).toEqual([
      t.ready,
      t.cancel,
    ]);
    expect(
      await db.telegramUpdateLog.count({
        where: {
          updateId: {
            in: [first.update_id, second.update_id, third.update_id],
          },
          status: "processed",
        },
      }),
    ).toBe(3);
  } finally {
    resume();
    await boss.stop();
  }
}, 30000);

it("uses T2 without asking about GREEN matches when the example catalog is complete", async () => {
  const chat = await linked();
  const extraction = await parseIssueText(sample, { catalog });
  expect(extraction.lines.every((line) => line.level === "GREEN")).toBe(true);
  await chat.send("اذن مينون 3 ثنائيه سيدني لفندق الكارما");
  expect((await chat.session()).state).toBe("REVIEW");
  expect(chat.api.messages.at(-1)?.text).toBe(t.ready);
});
