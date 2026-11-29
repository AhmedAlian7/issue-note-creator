import { ar } from "@/lib/i18n";
import { log } from "../log";
import { db } from "../db";
import { allowed } from "../permissions";
import { redeem, botEnabled } from "./accounts";
import type { TelegramApi } from "./api";
import type { TelegramJob } from "./update";
import { converse } from "./engine/worker";
import { listRecent, resend } from "./documents";
const t = ar.telegram;
export async function handleUpdate(job: TelegramJob, api: TelegramApi) {
  const reply = (text: string) =>
    job.callbackId
      ? api.answerCallbackQuery(job.callbackId, text)
      : api.sendMessage(job.chatId, text);
  if (!(await botEnabled())) return reply(t.unavailable);
  const link = await db.telegramLink.findUnique({
    where: { telegramUserId: job.senderId },
    include: {
      user: { select: { id: true, active: true, name: true, role: true } },
    },
  });
  const user =
    job.codeHash && !job.oversized
      ? await redeem(job.codeHash, job.senderId, job.chatId, job.updateId)
      : link?.active && link.chatId === BigInt(job.chatId)
        ? link.user
        : null;
  log.info(
    {
      updateId: job.updateId,
      senderId: job.senderId,
      chatId: job.chatId,
      kind: job.callbackId ? "callback" : job.command,
      userId: user?.id,
    },
    "telegram update received",
  );
  if (!user?.active || !allowed(user.role, "workspace")) return reply(t.denied);
  if (job.oversized) return reply(t.tooLong);
  if (job.unsupported) return reply(t.textOnly);
  if (job.edited && (job.command !== "other" || !job.text)) return;
  const actor = { id: user.id, role: user.role };
  if (job.callbackId) {
    await api.answerCallbackQuery(job.callbackId).catch(() => {});
    // A callback may only act on the session owned by the user who pressed it.
    const session = await db.telegramSession.findUnique({
      where: { chatId: job.chatId },
      select: { userId: true },
    });
    if (session && session.userId !== user.id) return;
    if (job.callbackData?.startsWith("pdf:"))
      return resend(api, job.chatId, actor, job.callbackData.slice(4), true);
    if (job.callbackData && job.messageId !== undefined)
      await converse(job.chatId, user.id, api, {
        type: "button",
        id: job.updateId,
        data: job.callbackData,
        callbackId: job.callbackId,
        messageId: job.messageId,
      });
    return;
  }
  if (job.command === "start") return reply(t.welcome(user.name));
  if (job.command === "last") return listRecent(api, job.chatId, actor);
  if (job.command === "resend")
    return resend(api, job.chatId, actor, job.resendNumber ?? "");
  if (job.command === "cancel" || job.command === "new")
    return converse(job.chatId, user.id, api, {
      type: job.command,
      id: job.updateId,
    });
  if (job.command === "other" && job.text)
    return converse(job.chatId, user.id, api, {
      type: "text",
      id: job.updateId,
      text: job.text,
      messageId: job.messageId,
      edited: job.edited,
    });
  return reply(t.help);
}
