import { PgBoss, fromPrisma, type WorkWithMetadataHandler } from "pg-boss";
import { db } from "../db";
import { log } from "../log";
import { projectUpdate, updateInput, type TelegramJob } from "./update";
import { handleUpdate } from "./handler";
import { recoverPendingUpdate } from "./engine/worker";
import type { TelegramApi } from "./api";
const legacyQueueName = "telegram-updates";
export const queueName = "telegram-conversation-updates";
let producer: Promise<PgBoss> | undefined;
export async function openQueue(worker = false) {
  const boss = new PgBoss({
    connectionString: process.env.DATABASE_URL,
    schedule: false,
    supervise: worker,
    max: 2,
  });
  boss.on("error", (error) =>
    log.warn({ errorType: error.name }, "telegram queue connection error"),
  );
  try {
    await boss.start();
    await boss.createQueue(queueName, {
      policy: "key_strict_fifo",
      retryLimit: 3,
      retryDelay: 5,
      retryBackoff: true,
      deleteAfterSeconds: 60,
    });
    return boss;
  } catch (error) {
    await boss.stop();
    throw error;
  }
}
function getProducer() {
  return (producer ??= openQueue().catch((error) => {
    producer = undefined;
    throw error;
  }));
}
export async function acceptUpdate(input: unknown, boss?: PgBoss) {
  const update = updateInput.parse(input);
  const job = projectUpdate(update);
  const queue = job ? (boss ?? (await getProducer())) : undefined;
  await db.$transaction(async (tx) => {
    if (job)
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(${BigInt(job.senderId)})::text`;
    const inserted = await tx.telegramUpdateLog.createMany({
      data: {
        updateId: update.update_id,
        senderId: job?.senderId,
        status: job ? "queued" : "ignored",
        kind: job
          ? job.callbackId
            ? "callback"
            : job.edited
              ? "edit"
              : "message"
          : "ignored",
      },
      skipDuplicates: true,
    });
    if (!inserted.count || !job || !queue) return;
    const count = await tx.telegramUpdateLog.count({
      where: {
        senderId: job.senderId,
        receivedAt: { gt: new Date(Date.now() - 60000) },
      },
    });
    if (count > 30) {
      await tx.telegramUpdateLog.update({
        where: { updateId: job.updateId },
        data: { status: "limited" },
      });
      return;
    }
    if (
      !(await queue.send(queueName, job, {
        singletonKey: String(job.chatId),
        db: fromPrisma(tx),
      }))
    )
      throw new Error("Telegram enqueue failed");
  });
}
export async function startConsumer(boss: PgBoss, api: TelegramApi) {
  const handle: WorkWithMetadataHandler<TelegramJob> = async ([
    { data, retryCount, retryLimit },
  ]) => {
    const where = { updateId: data.updateId };
    try {
      await handleUpdate(data, api);
      await db.telegramUpdateLog.update({
        where,
        data: { status: "processed" },
      });
    } catch (error) {
      log.warn(
        {
          updateId: data.updateId,
          senderId: data.senderId,
          retryCount,
          errorType: error instanceof Error ? error.name : "Unknown",
        },
        "telegram update failed",
      );
      await db.telegramUpdateLog.update({
        where,
        data: { status: "failed" },
      });
      // A failed FIFO head blocks the entire chat. After the final attempt the
      // update log keeps the failure while the queue releases the next update.
      if (retryCount >= retryLimit) {
        await recoverPendingUpdate(data.chatId, data.updateId).catch(() => {
          log.warn(
            { updateId: data.updateId, senderId: data.senderId },
            "telegram draft recovery failed",
          );
        });
        return;
      }
      // pg-boss persists thrown errors. Never pass a Telegram transport error through.
      throw new Error("Telegram update processing failed");
    }
  };
  const work = (name: string) =>
    boss.work(
      name,
      { pollingIntervalSeconds: 1, includeMetadata: true, localConcurrency: 2 },
      handle,
    );
  await work(queueName);
  if (await boss.getQueue(legacyQueueName)) await work(legacyQueueName);
}
