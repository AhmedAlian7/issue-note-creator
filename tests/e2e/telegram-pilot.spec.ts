import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { ar } from "@/lib/i18n";
import { db } from "@/server/db";
import { revokeLink } from "@/server/telegram/accounts";
import { sweepSessions } from "@/server/telegram/engine/worker";
import { openQueue, startConsumer } from "@/server/telegram/queue";
import { conversation } from "../fakes/telegram-conversation";
import { fixtures } from "../fixtures/telegram/cases";
import { catalog } from "../fixtures/telegram/catalog";

const t = ar.telegram;
const example = fixtures[0].text;
const note = "اذن مينون 3 كرسي طوكيو";
const setting = "telegram.previewMode";
const input = (name: string) =>
  fixtures.find((fixture) => fixture.name === name)!.text;

test("runs the keeper pilot through the webhook and fake Telegram API", async ({
  request,
}) => {
  test.setTimeout(240_000);
  const pilotCustomers: string[] = [];
  for (const { nameAr, aliases } of catalog.customers.slice(0, 2)) {
    if (!(await db.customer.findFirst({ where: { nameAr } }))) {
      const { id } = await db.customer.create({ data: { nameAr, aliases } });
      pilotCustomers.push(id);
    }
  }
  for (const { nameAr, aliases } of catalog.products.filter(({ id }) =>
    ["shell-3", "shell-2", "sydney-3", "sydney-2", "tokyo"].includes(id),
  )) {
    if (!(await db.product.findFirst({ where: { displayName: nameAr } })))
      await db.product.create({ data: { displayName: nameAr, aliases } });
  }
  const previous = await db.setting.findUnique({ where: { key: setting } });
  const mode = (value: string) =>
    db.setting.upsert({
      where: { key: setting },
      create: { key: setting, value },
      update: { value },
    });
  await db.setting.deleteMany({ where: { key: setting } });
  const boss = await openQueue(true);
  const parseModel = process.env.PARSE_MODEL;
  delete process.env.PARSE_MODEL;
  const keeper = await db.user.create({
    data: {
      name: "أمين الاختبار",
      username: "09600000001",
      role: "KEEPER",
      telegramLink: { create: { chatId: 14101, telegramUserId: 14101 } },
    },
  });
  const chat = conversation(14101);
  const latest = () => chat.api.messages.at(-1)?.text;
  const status = async (updateId: number) =>
    (await db.telegramUpdateLog.findUnique({ where: { updateId } }))?.status;
  async function post(update: { update_id: number }) {
    const response = await request.post("/api/telegram/webhook", {
      headers: {
        "X-Telegram-Bot-Api-Secret-Token": "isolated-test-webhook-secret",
      },
      data: update,
    });
    expect(response.status()).toBe(200);
  }
  async function dispatch(
    update: { update_id: number },
    expected = "processed",
  ) {
    await post(update);
    await expect
      .poll(() => status(update.update_id), { timeout: 20_000 })
      .toBe(expected);
  }
  const send = (text: string) => dispatch(chat.textUpdate(text));
  const press = (label: string) =>
    dispatch(chat.buttonUpdate(chat.button(label)));
  try {
    await startConsumer(boss, chat.api);
    await test.step("01 example and 20 default text preview", async () => {
      await send(example);
      expect(latest()).toContain(" | ");
      expect(latest()).toContain(t.previewTotal(17));
      expect((await chat.session()).state).toBe("REVIEW");
    });
    const issued =
      await test.step("12 double Confirm and duplicate delivery", async () => {
        const data = chat.button(t.confirm);
        const first = chat.buttonUpdate(data);
        await Promise.all([
          dispatch(first),
          dispatch(chat.buttonUpdate(data)),
          dispatch(first),
        ]);
        expect(chat.api.documents).toHaveLength(1);
        const rows = await db.issueNote.findMany({
          where: { createdById: keeper.id },
          include: { lines: { orderBy: { position: "asc" } } },
        });
        expect(rows).toHaveLength(1);
        expect(rows[0].lines.map((line) => line.quantity)).toEqual([
          2, 2, 4, 2, 7,
        ]);
        expect(
          Buffer.from(chat.api.documents[0].bytes.subarray(0, 5)).toString(),
        ).toBe("%PDF-");
        return rows[0];
      });
    await test.step("14 last and 15 resend", async () => {
      await send("/last");
      expect(latest()).toBe(t.lastTitle);
      await press(t.pdfCaption(issued.number!, "شركة MENON"));
      await send(`/resend ${issued.number}`);
      expect(chat.api.documents).toHaveLength(3);
      expect(chat.api.documents[2].bytes).toEqual(chat.api.documents[0].bytes);
    });
    await test.step("19 slow send and webhook redelivery", async () => {
      const sendDocument = chat.api.sendDocument.bind(chat.api);
      let release!: () => void;
      let blocked = false;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      chat.api.sendDocument = async (...args) => {
        blocked = true;
        await gate;
        return sendDocument(...args);
      };
      const resend = chat.textUpdate(`/resend ${issued.number}`);
      try {
        await post(resend);
        await expect.poll(() => blocked, { timeout: 20_000 }).toBe(true);
        await post(resend);
        expect(chat.api.documents).toHaveLength(3);
      } finally {
        release();
        chat.api.sendDocument = sendDocument;
      }
      await expect
        .poll(() => status(resend.update_id), { timeout: 20_000 })
        .toBe("processed");
      expect(chat.api.documents).toHaveLength(4);
    });
    await test.step("02 missing customer, 03 missing quantity and 06 typed answers", async () => {
      await send(input("missing customer"));
      expect(latest()).toContain(t.customerMissing);
      await send("مينون");
      expect(latest()).toContain(t.previewTotal(7));
      await send("/cancel");
      await send(input("missing quantity"));
      expect(latest()).toContain(t.quantity("كرسي طوكيو"));
      await send("٣");
      expect(latest()).toContain(t.previewTotal(3));
      await send("/cancel");
      await send("كرسي طوكيو");
      expect(latest()).toContain(t.customerMissing);
      expect(latest()).toContain(t.quantity("كرسي طوكيو"));
      await send("١. مينون");
      await send("٣");
      expect(latest()).toContain(t.previewTotal(3));
      await send("/cancel");
    });
    await test.step("04 add an unknown product", async () => {
      await send(input("unknown product"));
      await press(t.addProduct);
      await press(t.confirmProduct);
      expect((await chat.session()).state).toBe("REVIEW");
      expect(
        await db.product.count({ where: { displayName: "خزانه مرجان" } }),
      ).toBe(1);
      await send("/cancel");
    });
    await test.step("05 unknown customer", async () => {
      await send(input("unknown customer"));
      await press(t.askAdmin);
      expect(latest()).toBe(t.customerAdmin);
      await send("مينون");
      expect((await chat.session()).state).toBe("REVIEW");
      await send("/cancel");
    });
    // The phone script runs these as separate scenarios. Advance the rate-limit
    // window between groups so the simulator can run them back to back.
    await db.telegramUpdateLog.updateMany({
      where: { senderId: 14101 },
      data: { receivedAt: new Date(Date.now() - 61_000) },
    });
    await test.step("07 edit by text, 08 buttons, 09 undo and 10 cancel", async () => {
      await send(note);
      await send("خلي كرسي طوكيو 8");
      expect(latest()).toContain(t.previewTotal(8));
      await press(t.edit);
      await press("01 · ");
      await press(t.changeQuantity);
      await send("٩");
      expect(latest()).toContain(t.previewTotal(9));
      await press(t.undo);
      expect(latest()).toContain(t.previewTotal(8));
      await press(t.cancelButton);
      expect(latest()).toBe(t.cancel);
    });
    await test.step("11 expiry and 13 edited original", async () => {
      const original = chat.textUpdate(note);
      await dispatch(original);
      const stale = chat.buttonUpdate(chat.button(t.confirm));
      const edit = chat.textUpdate("اذن مينون 5 كرسي طوكيو");
      const edited = {
        update_id: edit.update_id,
        edited_message: { ...original.message, text: edit.message.text },
      };
      await dispatch(edited);
      await dispatch(stale);
      expect(latest()).toContain(t.previewTotal(5));
      const active = chat.buttonUpdate(chat.button(t.confirm));
      await db.telegramSession.update({
        where: { chatId: 14101 },
        data: { expiresAt: new Date(Date.now() + 30_000) },
      });
      await sweepSessions(chat.api);
      await sweepSessions(chat.api);
      expect(
        chat.api.messages.filter(({ text }) => text === t.expiring),
      ).toHaveLength(1);
      await db.telegramSession.update({
        where: { chatId: 14101 },
        data: { expiresAt: new Date(0) },
      });
      await sweepSessions(chat.api);
      await dispatch(active);
      expect(chat.api.messages.some(({ text }) => text === t.expired)).toBe(
        true,
      );
      expect(
        await db.issueNote.count({ where: { createdById: keeper.id } }),
      ).toBe(1);
    });
    await test.step("17 group and 18 voice", async () => {
      const group = chat.textUpdate(note);
      const before = chat.api.messages.length;
      const groupUpdate = {
        ...group,
        message: {
          ...group.message,
          chat: { ...group.message.chat, type: "group" },
        },
      };
      await dispatch(groupUpdate, "ignored");
      expect(chat.api.messages).toHaveLength(before);
      const voice = chat.textUpdate("");
      const update = {
        ...voice,
        message: {
          ...voice.message,
          voice: { file_id: "fake-voice", duration: 1 },
        },
      };
      await dispatch(update);
      expect(latest()).toBe(t.textOnly);
      expect((await chat.session()).state).toBe("CANCELLED");
    });
    await test.step("21 numbered and 22 image preview", async () => {
      await mode("numbered");
      await send(note);
      expect(latest()).not.toContain("|");
      expect(latest()?.split("\n")).toHaveLength(5);
      await send("/cancel");
      await mode("image");
      await send(note);
      expect(chat.api.photos).toHaveLength(1);
      const photo = chat.api.photos[0];
      const before = photo.bytes;
      expect(Buffer.from(before.subarray(0, 8)).toString("hex")).toBe(
        "89504e470d0a1a0a",
      );
      await press(t.edit);
      await press("01 · ");
      await press(t.changeQuantity);
      await send("٦");
      expect(chat.api.photos).toHaveLength(1);
      expect(photo.bytes).not.toEqual(before);
      await press(t.confirm);
      expect(photo.caption).toContain(t.confirmed);
      expect(chat.api.documents).toHaveLength(5);
    });
    await test.step("16 revoked keeper", async () => {
      await send(note);
      const old = chat.buttonUpdate(chat.button(t.confirm));
      await revokeLink({ id: keeper.id, role: "OWNER" }, keeper.id);
      await send("/help");
      expect(latest()).toBe(t.denied);
      await dispatch(old);
      expect(chat.api.callbacks.at(-1)?.text).toBe(t.denied);
      expect(chat.api.documents).toHaveLength(5);
    });
    await test.step("23 export pilot corrections and questions", () => {
      const rows = execFileSync(
        process.execPath,
        ["--import", "tsx", "scripts/telegram-export-failures.ts"],
        {
          encoding: "utf8",
        },
      )
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line));
      expect(rows).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            originalMessage: note,
            changed: true,
            firstGuess: [
              expect.objectContaining({
                lines: [expect.objectContaining({ quantity: 3 })],
              }),
            ],
            finalResult: [
              expect.objectContaining({
                lines: [expect.objectContaining({ quantity: 8 })],
              }),
            ],
          }),
          expect.objectContaining({
            originalMessage: "كرسي طوكيو",
            questions: expect.arrayContaining([
              expect.objectContaining({ kind: "quantity" }),
            ]),
          }),
        ]),
      );
      expect(rows.some((row) => row.originalMessage === example)).toBe(false);
    });
  } finally {
    await boss.stop();
    if (parseModel !== undefined) process.env.PARSE_MODEL = parseModel;
    if (typeof previous?.value === "string") await mode(previous.value);
    else await db.setting.deleteMany({ where: { key: setting } });
    // Keep the issued-note history while isolating aliases from later AI tests.
    await db.customer.updateMany({
      where: { id: { in: pilotCustomers } },
      data: { active: false },
    });
  }
});
