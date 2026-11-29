import { PgBoss, fromPrisma } from "pg-boss";
import { db } from "../db";
import { projectUpdate, updateInput, type TelegramJob } from "./update";
import { handleUpdate } from "./handler";
import type { TelegramApi } from "./api";
export const queueName = "telegram-updates";
let producer: Promise<PgBoss> | undefined;
export async function openQueue(worker = false) {
  const boss = new PgBoss({
    connectionString: process.env.DATABASE_URL,
    schedule: false,
    supervise: worker,
    max: 2,
  });
  boss.on("error", () => console.error("Telegram queue connection error"));
  try {
    await boss.start();
    await boss.createQueue(queueName, {
      retryLimit: 3,
      retryDelay: 5,
      retryBackoff: true,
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
    if (!(await queue.send(queueName, job, { db: fromPrisma(tx) })))
      throw new Error("Telegram enqueue failed");
  });
}
export async function startConsumer(boss: PgBoss, api: TelegramApi) {
  await boss.work<TelegramJob>(
    queueName,
    { pollingIntervalSeconds: 1 },
    async ([{ data }]) => {
      const where = { updateId: data.updateId };
      try {
        await handleUpdate(data, api);
        await db.telegramUpdateLog.update({
          where,
          data: { status: "processed" },
        });
      } catch {
        await db.telegramUpdateLog.update({
          where,
          data: { status: "failed" },
        });
        // pg-boss persists thrown errors. Never pass a Telegram transport error through.
        throw new Error("Telegram update processing failed");
      }
    },
  );
}
