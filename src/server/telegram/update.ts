import { z } from "zod";
import { digest } from "../auth";
export const allowedUpdates = [
  "message",
  "edited_message",
  "callback_query",
] as const;
const sender = z.object({ id: z.int().positive() });
const message = z.object({
  message_id: z.int().positive().optional(),
  chat: z.object({ id: z.int(), type: z.string() }),
  from: sender.optional(),
  text: z.string().optional(),
});
export const updateInput = z.object({
  update_id: z.int().nonnegative(),
  message: message.optional(),
  edited_message: message.optional(),
  callback_query: z
    .object({
      id: z.string().max(256),
      data: z.string().max(64).optional(),
      from: sender,
      message: message.optional(),
    })
    .optional(),
});
// Keep one-time credentials and unrelated update fields out of persisted jobs.
export function projectUpdate(input: z.infer<typeof updateInput>) {
  const callback = input.callback_query;
  const msg = callback?.message ?? input.message ?? input.edited_message;
  const from = callback?.from ?? msg?.from;
  if (!msg || msg.chat.type !== "private" || !from || from.id !== msg.chat.id)
    return null;
  const rawText = msg.text ?? "";
  const text = rawText.trim();
  const oversized = !callback && rawText.length > 4096;
  const unsupported = !callback && !text;
  const start =
    !callback &&
    !oversized &&
    !unsupported &&
    input.message &&
    /^\/start(?:\s+([A-Za-z0-9_-]{1,64}))?$/.exec(text);
  const command = callback
    ? "other"
    : start
      ? "start"
      : text === "/new"
        ? "new"
        : text === "/cancel"
          ? "cancel"
          : text === "/last"
            ? "last"
            : /^\/resend(?:\s|$)/u.test(text)
              ? "resend"
              : text.startsWith("/")
                ? "help"
                : "other";
  return {
    updateId: input.update_id,
    senderId: from.id,
    chatId: msg.chat.id,
    callbackId: callback?.id,
    callbackData: callback?.data,
    messageId: msg.message_id,
    edited: Boolean(input.edited_message && !callback),
    resendNumber:
      command === "resend" && !oversized ? text.slice(7).trim() : undefined,
    command,
    text:
      command === "other" && !callback && !oversized && !unsupported
        ? text
        : undefined,
    codeHash: start && start[1] ? digest(start[1]) : undefined,
    oversized,
    unsupported,
  };
}
export type TelegramJob = NonNullable<ReturnType<typeof projectUpdate>>;
