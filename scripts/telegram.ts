import "dotenv/config";
import {
  telegramApi,
  telegramClient,
  withTelegramRetry,
} from "../src/server/telegram/api";
import {
  acceptUpdate,
  openQueue,
  startConsumer,
} from "../src/server/telegram/queue";
import { allowedUpdates } from "../src/server/telegram/update";
import { db } from "../src/server/db";
import { sweepSessions } from "../src/server/telegram/engine/worker";
import {
  registerTelegramWebhook,
  telegramWebhookInfo,
} from "../src/server/telegram/webhook";

async function main() {
  const command = process.argv[2];
  if (command === "set-webhook") {
    if (!(await registerTelegramWebhook())) throw new Error();
    return;
  }
  if (command === "webhook-info") {
    const info = await telegramWebhookInfo();
    if (!info) throw new Error();
    console.log(JSON.stringify(info, null, 2));
    return;
  }
  const client = telegramClient();
  if (command === "delete-webhook") {
    await withTelegramRetry(() => client.deleteWebhook());
    return;
  }
  if (command !== "poll" && command !== "worker") throw new Error();
  const polling = command === "poll";
  if (polling !== (process.env.TELEGRAM_MODE === "polling")) throw new Error();
  if (polling && (await withTelegramRetry(() => client.getWebhookInfo())).url)
    throw new Error("Polling requires a bot without a webhook");
  const api = telegramApi(client);
  if (polling) await api.getMe();
  const boss = await openQueue(true);
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  let sweep: Promise<void> | undefined;
  const timer = setInterval(() => {
    sweep ??= sweepSessions(api)
      .catch(() => console.error("Telegram session sweep failed"))
      .finally(() => {
        sweep = undefined;
      });
  }, 5_000);
  try {
    await startConsumer(boss, api);
    if (!polling) {
      await new Promise<void>((resolve) => {
        if (controller.signal.aborted) resolve();
        else
          controller.signal.addEventListener("abort", () => resolve(), {
            once: true,
          });
      });
      return;
    }
    let offset = 0;
    while (!controller.signal.aborted) {
      const updates = await withTelegramRetry(() =>
        client.getUpdates({
          offset,
          timeout: 15,
          allowed_updates: [...allowedUpdates],
        }),
      );
      for (const update of updates) {
        await acceptUpdate(update, boss);
        offset = update.update_id + 1;
      }
    }
  } catch (error) {
    if (!controller.signal.aborted) throw error;
  } finally {
    clearInterval(timer);
    await sweep;
    await boss.stop();
    await db.$disconnect();
  }
}
main().catch(() => {
  console.error(
    "Telegram command failed. Check the mode, credentials, database and network.",
  );
  process.exitCode = 1;
});
