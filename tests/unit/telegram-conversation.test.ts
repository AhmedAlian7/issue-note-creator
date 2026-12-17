import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { ar } from "@/lib/i18n";
import { db } from "@/server/db";
import { renderNotePdf } from "@/pdf/render-note-pdf";
import {
  draftData,
  question,
  type Resolution,
  type Session,
} from "@/server/telegram/engine/model";
import { sweepSessions } from "@/server/telegram/engine/worker";
import { revokeLink } from "@/server/telegram/accounts";
import { normalize } from "@/ai/matching";
import { parseIssueText } from "@/ai/text";
import {
  openQueue,
  startConsumer,
  acceptUpdate,
  queueName,
} from "@/server/telegram/queue";
import { conversation } from "../fakes/telegram-conversation";
import { catalog } from "../fixtures/telegram/catalog";
import { fixtures } from "../fixtures/telegram/cases";

const mock = vi.hoisted(() => ({
  answer: vi.fn(),
  extract: vi.fn(),
  edits: vi.fn(),
}));
vi.mock("@/ai/groq", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/ai/groq")>()),
  extractEdits: mock.edits,
}));
vi.mock("@/pdf/render-note-pdf", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/pdf/render-note-pdf")>();
  return { ...actual, renderNotePdf: vi.fn(actual.renderNotePdf) };
});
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
  mock.extract.mockImplementation(async (_text, _catalog, { hints }) => ({
    draft: hints,
  }));
  mock.answer.mockResolvedValue([]);
  mock.edits.mockResolvedValue({ draft: { operations: [] } });
  await db.customer.createMany({
    data: catalog.customers.map((row) => ({ ...row, id: ids[row.id] })),
  });
  await db.product.createMany({
    data: catalog.products
      .filter((row) => row.id !== "tokyo")
      .map((row) => ({
        displayName: row.nameAr,
        aliases: row.aliases,
        id: ids[row.id],
      })),
  });
  await db.customer.create({
    data: { nameAr: "شركة ريجنسي", aliases: ["ريجنسي"] },
  });
});
afterAll(() => vi.unstubAllEnvs());

async function linked(role: "KEEPER" | "ADMIN" = "KEEPER") {
  const id = randomUUID();
  const chatId = nextChatId++;
  await db.user.create({
    data: {
      id,
      name: "أمين التجربة",
      username: id,
      role,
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
  expect(
    await db.product.count({ where: { displayName: "كرسي طوكيو مبطن" } }),
  ).toBe(0);
  await chat.press(create);
  await chat.press(create);
  const created = await db.product.findMany({
    where: { displayName: "كرسي طوكيو مبطن" },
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
  expect(chat.api.messages[0].text).toContain(t.previewTitle);
  expect(chat.button(t.confirm)).toMatch(/^r:/u);
  expect(
    await db.auditLog.count({
      where: { userId: chat.id, entityId: created[0].id, action: "create" },
    }),
  ).toBe(1);
  expect(await db.issueNote.count({ where: { createdById: chat.id } })).toBe(0);
}, 30000);

it("offers recent customers for a missing or unknown customer and keeps unknown customers out of the catalog", async () => {
  const chat = await linked();
  const fourth = await db.customer.findFirstOrThrow({
    where: { nameAr: "شركة ريجنسي" },
  });
  const fifth = await db.customer.create({
    data: { nameAr: "عميل قليل الاستخدام" },
  });
  const ordered = [ids.palace, ids.menon, ids.house, fourth.id, fifth.id];
  let number = 72643;
  await db.issueNote.createMany({
    data: ordered.flatMap((customerId, rank) =>
      Array.from({ length: 5 - rank }, () => ({
        customerId,
        createdById: chat.id,
        date: new Date(),
        number: number++,
        status: "CONFIRMED" as const,
      })),
    ),
  });
  await chat.send("اذن زبون خارج السجل 3 ثنائيه سيدني");
  expect(chat.api.messages[0].text).toContain(
    t.customerUnknown("زبون خارج السجل"),
  );
  const keyboard = chat.api.messages[0].keyboard;
  expect(
    questions(await chat.session())[0]
      .choices.slice(0, 4)
      .map(({ id }) => id),
  ).toEqual(ordered.slice(0, 4));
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
  const edit = (label: string) =>
    chat.press(chat.button(label, chat.api.messages[0].keyboard));
  await edit(t.edit);
  await edit(t.changeCustomer);
  await edit(fourth.nameAr);
  expect(mockNote(await chat.session())[0].customer.id).toBe(fourth.id);

  const missing = await linked();
  await missing.send("3 ثنائيه سيدني");
  expect(missing.api.messages[0].text).toContain(t.customerMissing);
  await missing.send("مينون");
  expect((await missing.session()).state).toBe("REVIEW");
});

it("renders the configured image preview with the review controls", async () => {
  const chat = await linked();
  const key = "telegram.previewMode";
  await db.setting.create({ data: { key, value: "image" } });
  try {
    await chat.send("اذن مينون 3 ثنائيه سيدني");
    expect(chat.api.photos).toHaveLength(1);
    const [photo] = chat.api.photos;
    expect(Buffer.from(photo.bytes.subarray(0, 8)).toString("hex")).toBe(
      "89504e470d0a1a0a",
    );
    expect(chat.button(t.confirm, photo.keyboard)).toMatch(/^r:/);
  } finally {
    await db.setting.delete({ where: { key } });
  }
}, 30000);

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
  expect(chat.api.messages[0].text).toContain(t.previewMore(2));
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
      t.simpleMode,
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
  expect(chat.api.messages.at(-1)?.text).toContain(t.previewTitle);
});

it("rejects a cross-account draft callback and stops confirmation after revocation", async () => {
  const keeper = await linked();
  const other = await linked("ADMIN");
  await keeper.send("اذن مينون 3 ثنائيه سيدني");
  const confirm = keeper.buttonUpdate(keeper.button(t.confirm));
  const owned = await keeper.session();
  // Exercise the ownership check even if an old session survives a link change.
  await db.telegramSession.create({
    data: {
      ...owned,
      chatId: other.chatId,
      draftJson: draftData.parse(owned.draftJson),
      pendingQuestions: questions(owned),
    },
  });
  await other.dispatch({
    ...confirm,
    callback_query: {
      ...confirm.callback_query,
      from: { id: other.chatId },
      message: {
        ...confirm.callback_query.message,
        chat: { id: other.chatId, type: "private" },
      },
    },
  });
  expect((await keeper.session()).state).toBe("REVIEW");
  expect((await other.session()).state).toBe("REVIEW");
  expect(other.api.documents).toHaveLength(0);
  await revokeLink({ id: other.id, role: "ADMIN" }, keeper.id);
  await keeper.dispatch(confirm);
  expect(keeper.api.callbacks.at(-1)?.text).toBe(t.denied);
  expect(keeper.api.documents).toHaveLength(0);
  expect(await db.issueNote.count({ where: { createdById: keeper.id } })).toBe(
    0,
  );
});

it("advances to the next queued message after a terminal update failure", async () => {
  const chat = await linked();
  const boss = await openQueue(true);
  try {
    await boss.updateQueue(queueName, { retryLimit: 0 });
    await startConsumer(boss, chat.api);
    const bad = chat.textUpdate("اذن مينون 3 ثنائيه سيدني");
    const good = chat.textUpdate("اذن قصر الأناقة 2 ثلاثيه جولد");
    vi.spyOn(chat.api, "sendMessage").mockRejectedValueOnce(
      new Error("test transport failure"),
    );
    await acceptUpdate(bad, boss);
    await acceptUpdate(good, boss);
    await vi.waitFor(
      async () => {
        expect(
          await db.telegramUpdateLog.findUnique({
            where: { updateId: good.update_id },
          }),
        ).toMatchObject({ status: "processed" });
      },
      { timeout: 12000 },
    );
    expect(
      await db.telegramUpdateLog.findUnique({
        where: { updateId: bad.update_id },
      }),
    ).toMatchObject({ status: "failed" });
    expect(mockNote(await chat.session())[0].customer.id).toBe(ids.palace);
  } finally {
    await boss.updateQueue(queueName, { retryLimit: 3 });
    await boss.stop();
  }
}, 30000);

it("requires the new acknowledgement button for an identical confirmed note in the same chat", async () => {
  const chat = await linked();
  const input = "اذن مينون 3 ثنائيه سيدني";
  const confirm = async () => {
    vi.mocked(renderNotePdf).mockResolvedValueOnce(Buffer.from("%PDF-test"));
    await chat.press(chat.button(t.confirm));
  };
  await chat.send(input);
  await confirm();
  await chat.send(input);
  const original = chat.button(t.confirm);
  await chat.press(original);
  expect(chat.api.messages.at(-1)?.text).toContain(
    t.duplicateWarning(1).split(" (")[0],
  );
  await chat.press(original);
  expect(chat.api.documents).toHaveLength(1);
  vi.mocked(renderNotePdf).mockResolvedValueOnce(Buffer.from("%PDF-test"));
  await chat.press(chat.button(t.confirmDuplicate));
  expect(chat.api.documents).toHaveLength(2);
  const other = await linked();
  await other.send(input);
  vi.mocked(renderNotePdf).mockResolvedValueOnce(Buffer.from("%PDF-test"));
  await other.press(other.button(t.confirm));
  expect(other.api.documents).toHaveLength(1);
});

it("applies every button edit in place, asks about unmatched replacements, and cancels", async () => {
  const chat = await linked();
  await chat.send("اذن مينون 3 ثنائيه سيدني\n2 ثلاثيه جولد");
  const press = (label: string) => chat.press(chat.button(label));
  const line = async (label: string, serial = "01") => {
    await press(t.edit);
    await press(serial + " · ");
    await press(label);
  };
  const draft = async () => mockNote(await chat.session())[0];
  await line(t.changeQuantity);
  await chat.send("٨");
  expect((await draft()).lines[0].quantity).toBe(8);
  expect(chat.api.messages[0].text).toContain("✦");
  await line(t.changeProduct);
  await chat.send("فوتيه سيدني");
  expect((await draft()).lines[0].productId).toBe(ids["sydney-1"]);
  await line(t.setRemarks);
  await chat.send("فندق الكارما");
  expect((await draft()).lines[0].remarks).toBe("فندق الكارما");
  await line(t.setRemarks);
  await chat.send("مسح");
  expect((await draft()).lines[0].remarks).toBeNull();
  await line(t.deleteLine, "02");
  expect((await draft()).lines).toHaveLength(1);
  expect(chat.api.messages[0].text).toContain(t.previewRemoved);
  await press(t.edit);
  await press(t.addLine);
  await chat.send("٢ كرسي غير معروف إطلاقا");
  expect((await chat.session()).state).toBe("NEEDS_INFO");
  expect(questions(await chat.session())[0].kind).toBe("product");
  await press(t.undo);
  expect((await draft()).lines).toHaveLength(1);
  await press(t.edit);
  await press(t.changeCustomer);
  await chat.send("ريجنسي");
  expect(chat.api.messages[0].text).toContain("شركة ريجنسي");
  await press(t.cancelButton);
  expect((await chat.session()).state).toBe("CANCELLED");
  expect(chat.api.messages).toHaveLength(1);
  expect(chat.api.messages[0].text).toBe(t.cancel);
});

it("applies the five text examples and retains ten undo levels", async () => {
  const chat = await linked();
  const unknownProduct = "كرسي ميلانو";
  await chat.send(sample.replace("كرسي طوكيو", unknownProduct));
  mock.answer.mockImplementationOnce(async (session: Session) =>
    session.questions.flatMap<Resolution>((q) => {
      const base = {
        questionId: q.id,
        choice: null,
        quantity: null,
        text: null,
      };
      if (q.kind !== "product") return [];
      return [
        q.line === 4
          ? { ...base, action: "new" }
          : { ...base, action: "pick", choice: 1 },
      ];
    }),
  );
  await chat.send("رد");
  await chat.send(unknownProduct);
  await chat.press(chat.button(t.confirmProduct));
  const draft = async () => mockNote(await chat.session())[0];
  await chat.send(`خلي ${unknownProduct} 8`);
  expect((await draft()).lines[4].quantity).toBe(8);
  await chat.send("شيل السطر التالت");
  expect((await draft()).lines[2].productId).toBe(ids["sydney-2"]);
  await chat.send("ضيف 2 فوتيه سيدني");
  expect((await draft()).lines.at(-1)).toMatchObject({
    productId: ids["sydney-1"],
    quantity: 2,
  });
  await chat.send("العميل ريجنسي مش مينون");
  expect(chat.api.messages[0].text).toContain("شركة ريجنسي");
  await chat.send("ضيف ملاحظة فندق الكارما");
  expect(
    (await draft()).lines.every((line) => line.remarks === "فندق الكارما"),
  ).toBe(true);
  expect(mock.edits).toHaveBeenCalledWith(
    "ضيف ملاحظة فندق الكارما",
    expect.objectContaining({
      customerId: (await draft()).customer.id,
      lines: expect.arrayContaining([
        expect.objectContaining({ productId: ids["sydney-1"] }),
      ]),
    }),
    expect.anything(),
    expect.any(AbortSignal),
  );
  for (let quantity = 9; quantity < 19; quantity++)
    await chat.send(`خلي ${unknownProduct} ${quantity}`);
  for (let i = 0; i < 10; i++) await chat.press(chat.button(t.undo));
  expect((await draft()).lines[3].quantity).toBe(8);
  expect(() => chat.button(t.undo)).toThrow();
  expect(chat.api.messages).toHaveLength(1);
}, 30000);

it("reparses only the original edited message and invalidates its old confirm button", async () => {
  const chat = await linked();
  const original = chat.textUpdate("اذن مينون 3 ثنائيه سيدني");
  await chat.dispatch(original);
  const stale = chat.button(t.confirm);
  const unrelated = chat.textUpdate("3");
  await chat.edit(unrelated, "اذن مينون 5 ثنائيه سيدني");
  expect(mockNote(await chat.session())[0].lines[0].quantity).toBe(3);
  await chat.edit(original, "اذن ريجنسي\nثنائيه سيدني");
  expect((await chat.session()).state).toBe("NEEDS_INFO");
  await chat.press(stale);
  expect(chat.api.documents).toHaveLength(0);
  await chat.send("5");
  expect((await chat.session()).state).toBe("REVIEW");
  expect(chat.api.messages[0].text).toContain("شركة ريجنسي");
  expect(mockNote(await chat.session())[0].lines[0].quantity).toBe(5);
  expect(chat.api.messages).toHaveLength(1);
});

it("keeps the draft when rendering fails and retries delivery using the same issued note", async () => {
  const chat = await linked();
  await chat.send("اذن مينون 3 ثنائيه سيدني");
  const renderer = vi.mocked(renderNotePdf);
  renderer.mockRejectedValueOnce(new Error("render failed"));
  const first = chat.buttonUpdate(chat.button(t.confirm));
  await chat.dispatch(first);
  await chat.dispatch(first);
  expect((await chat.session()).state).toBe("REVIEW");
  expect(chat.api.messages[0].text).toContain(t.confirmFailed);
  expect(await db.issueNote.count({ where: { createdById: chat.id } })).toBe(0);
  const transport = vi
    .spyOn(chat.api, "sendDocument")
    .mockRejectedValueOnce(new Error("send failed"));
  renderer.mockResolvedValueOnce(
    Buffer.from("%PDF-test") as Awaited<ReturnType<typeof renderNotePdf>>,
  );
  await chat.press(chat.button(t.confirm));
  const note = await db.issueNote.findFirstOrThrow({
    where: { createdById: chat.id },
  });
  expect((await chat.session()).state).toBe("REVIEW");
  expect(chat.api.messages[0].text).toContain(t.deliveryFailed);
  const retry = chat.button(t.retryPdf);
  const duplicate = chat.buttonUpdate(retry);
  await Promise.all([
    chat.dispatch(duplicate),
    chat.press(retry),
    chat.dispatch(duplicate),
  ]);
  expect((await chat.session()).state).toBe("CONFIRMED");
  expect(await db.issueNote.count({ where: { createdById: chat.id } })).toBe(1);
  expect(chat.api.documents).toHaveLength(1);
  expect(transport).toHaveBeenCalledTimes(2);
  expect(chat.api.documents[0].filename).toBe(`issue-note-${note.number}.pdf`);
  expect(chat.api.messages[0].text).toContain(t.confirmed);

  await chat.send("/last");
  await chat.press(chat.button(t.pdfCaption(note.number!, "شركة MENON")));
  expect(chat.api.documents).toHaveLength(2);
  await chat.send(`/resend ${note.number}`);
  expect(chat.api.documents).toHaveLength(3);
  const outsider = await linked();
  await outsider.send("/last");
  expect(outsider.api.messages.at(-1)?.text).toBe(t.lastEmpty);
  await outsider.send(`/resend ${note.number}`);
  await outsider.press(`pdf:${note.id}`);
  expect(outsider.api.messages.at(-1)?.text).toBe(t.resendMissing);
  expect(outsider.api.documents).toHaveLength(0);
  const admin = await linked("ADMIN");
  await admin.send("/last");
  expect(admin.api.messages.at(-1)?.text).toBe(t.lastEmpty);
  await admin.send(`/resend ${note.number}`);
  expect(admin.api.documents).toHaveLength(1);
}, 30000);
