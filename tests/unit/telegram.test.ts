import { beforeAll, afterAll, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { db } from "@/server/db";
import { ar } from "@/lib/i18n";
import { digest } from "@/server/auth";
import {
  generateLink,
  revokeLink,
  setEnabled,
  redeem,
} from "@/server/telegram/accounts";
import {
  openQueue,
  startConsumer,
  acceptUpdate,
} from "@/server/telegram/queue";
import { handleUpdate } from "@/server/telegram/handler";
import { projectUpdate, updateInput } from "@/server/telegram/update";
import { POST } from "@/app/api/telegram/webhook/route";
import { FakeTelegramApi } from "../fakes/telegram";

const api = new FakeTelegramApi();
const actor = { id: randomUUID(), role: "ADMIN" } as const;
const keeper = randomUUID();
const message = (id: number, text: string, sender = 100) => ({
  update_id: id,
  message: {
    chat: { id: sender, type: "private" },
    from: { id: sender },
    text,
  },
});
const send = (id: number, text: string, sender = 100) =>
  handleUpdate(projectUpdate(message(id, text, sender))!, api);
const code = async () =>
  new URL((await generateLink(actor, keeper))!).searchParams.get("start")!;
let boss: Awaited<ReturnType<typeof openQueue>>;
beforeAll(async () => {
  vi.stubEnv("TELEGRAM_MODE", "webhook");
  vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", "fixture-secret");
  vi.stubEnv("TELEGRAM_BOT_USERNAME", "warehouse_test_bot");
  await db.user.createMany({
    data: [
      { ...actor, name: "مدير", username: actor.id },
      { id: keeper, role: "KEEPER", name: "أمين", username: keeper },
    ],
  });
  boss = await openQueue(true);
}, 30000);
afterAll(async () => {
  await boss?.stop();
  vi.unstubAllEnvs();
});
it("authenticates, commits one job for repeated deliveries and consumes it without Telegram", async () => {
  const post = (
    secret?: string,
    body = JSON.stringify(message(101, "/help")),
  ) =>
    POST(
      new Request("http://localhost/api/telegram/webhook", {
        method: "POST",
        headers: secret ? { "X-Telegram-Bot-Api-Secret-Token": secret } : {},
        body,
      }),
    );
  expect((await post("incorrect")).status).toBe(401);
  expect((await post()).status).toBe(401);
  expect((await post("fixture-secret", "x".repeat(65537))).status).toBe(413);
  expect(await db.telegramUpdateLog.count({ where: { updateId: 101 } })).toBe(
    0,
  );
  const replies = await Promise.all([
    post("fixture-secret"),
    post("fixture-secret"),
  ]);
  expect(replies.map((r) => r.status)).toEqual([200, 200]);
  await startConsumer(boss, api);
  await vi.waitFor(
    () =>
      expect(api.messages).toEqual([{ chatId: 100, text: ar.telegram.denied }]),
    { timeout: 12000 },
  );
  await vi.waitFor(async () =>
    expect(
      await db.telegramUpdateLog.count({
        where: { updateId: 101, status: "processed" },
      }),
    ).toBe(1),
  );
}, 30000);
it("ignores group and channel updates", async () => {
  await acceptUpdate(
    {
      update_id: 102,
      message: {
        chat: { type: "group", id: -20 },
        from: { id: 100 },
        text: "/help",
      },
    },
    boss,
  );
  await acceptUpdate({ update_id: 103, channel_post: {} }, boss);
  expect(
    await db.telegramUpdateLog.count({
      where: { status: "ignored", updateId: { in: [102, 103] } },
    }),
  ).toBe(2);
});
it("links by name, refuses replay, expiration, inactive and revoked accounts", async () => {
  const token = await code();
  await send(201, "/start " + token);
  expect(api.messages.at(-1)?.text).toBe(ar.telegram.welcome("أمين"));
  await send(201, "/start " + token);
  expect(api.messages.at(-1)?.text).toBe(ar.telegram.welcome("أمين"));
  await send(202, "/start " + token, 101);
  expect(api.messages.at(-1)?.text).toBe(ar.telegram.denied);
  await send(203, "/help");
  expect(api.messages.at(-1)?.text).toBe(ar.telegram.help);
  await send(204, "س".repeat(4097));
  expect(api.messages.at(-1)?.text).toBe(ar.telegram.tooLong);
  for (const kind of ["voice", "photo", "sticker", "location"]) {
    const update = message(209, "");
    await handleUpdate(
      projectUpdate(
        updateInput.parse({
          ...update,
          message: {
            chat: update.message.chat,
            from: update.message.from,
            [kind]: {},
            caption: "/cancel",
          },
        }),
      )!,
      api,
    );
    expect(api.messages.at(-1)?.text).toBe(ar.telegram.textOnly);
  }
  const expired = await code();
  await db.telegramLinkCode.update({
    where: { codeHash: digest(expired) },
    data: { expiresAt: new Date(0) },
  });
  expect(await redeem(digest(expired), 101, 101, 207)).toBeNull();
  await send(207, "/start " + expired, 101);
  expect(api.messages.at(-1)?.text).toBe(ar.telegram.denied);
  await db.user.update({ where: { id: keeper }, data: { active: false } });
  await send(205, "/help");
  expect(api.messages.at(-1)?.text).toBe(ar.telegram.denied);
  await db.user.update({ where: { id: keeper }, data: { active: true } });
  const pending = await code();
  await revokeLink(actor, keeper);
  expect(await redeem(digest(pending), 101, 101, 208)).toBeNull();
  await send(206, "/help");
  expect(api.messages.at(-1)?.text).toBe(ar.telegram.denied);
});
it("answers unavailable while disabled", async () => {
  await setEnabled(actor, false);
  try {
    await send(301, "/start");
    expect(api.messages.at(-1)?.text).toBe(ar.telegram.unavailable);
  } finally {
    await setEnabled(actor, true);
  }
});
it("limits each sender independently", async () => {
  for (let id = 500; id <= 530; id++)
    await acceptUpdate(message(id, "/help", 900), boss);
  await acceptUpdate(message(531, "/help", 901), boss);
  expect(
    await db.telegramUpdateLog.count({
      where: { updateId: 530, status: "limited" },
    }),
  ).toBe(1);
  expect(
    await db.telegramUpdateLog.count({
      where: { updateId: 531, status: "limited" },
    }),
  ).toBe(0);
});
