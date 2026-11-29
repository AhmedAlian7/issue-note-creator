import { ar } from "@/lib/i18n";
import { db } from "../db";
import { allowed } from "../permissions";
import { redeem, botEnabled } from "./accounts";
import type { TelegramApi } from "./api";
import type { TelegramJob } from "./update";
const t = ar.telegram;
export async function handleUpdate(job: TelegramJob, api: TelegramApi) {
  const reply = (text: string) =>
    job.callbackId
      ? api.answerCallbackQuery(job.callbackId, text)
      : api.sendMessage(job.chatId, text);
  if (!(await botEnabled())) return reply(t.unavailable);
  const link = await db.telegramLink.findUnique({
    where: { telegramUserId: job.senderId },
    include: { user: { select: { active: true, name: true, role: true } } },
  });
  const user =
    job.codeHash && !job.oversized
      ? await redeem(job.codeHash, job.senderId, job.chatId, job.updateId)
      : link?.active && link.chatId === BigInt(job.chatId)
        ? link.user
        : null;
  if (!user?.active || !allowed(user.role, "workspace")) return reply(t.denied);
  if (job.oversized) return reply(t.tooLong);
  if (job.callbackId) return api.answerCallbackQuery(job.callbackId);
  return reply(job.command === "start" ? t.welcome(user.name) : t.help);
}
