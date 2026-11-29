import { z } from "zod";
import { digest } from "../auth";
export const allowedUpdates = [
  "message",
  "edited_message",
  "callback_query",
] as const;
const sender = z.object({ id: z.int().positive() });
const message = z.object({
  chat: z.object({ id: z.int(), type: z.string() }),
  from: sender.optional(),
  text: z.string().optional(),
  caption: z.string().optional(),
});
export const updateInput = z.object({
  update_id: z.int().nonnegative(),
  message: message.optional(),
  edited_message: message.optional(),
  callback_query: z
    .object({
      id: z.string().max(256),
      from: sender,
      message: message.optional(),
    })
    .optional(),
});
// Keep raw chat content and one-time credentials out of persisted jobs.
export function projectUpdate(input: z.infer<typeof updateInput>) {
  const callback = input.callback_query;
  const msg = callback?.message ?? input.message ?? input.edited_message;
  const from = callback?.from ?? msg?.from;
  if (!msg || msg.chat.type !== "private" || !from || from.id !== msg.chat.id)
    return null;
  const text = msg.text ?? msg.caption ?? "";
  const start =
    !callback &&
    input.message &&
    /^\/start(?:\s+([A-Za-z0-9_-]{1,64}))?$/.exec(text.trim());
  return {
    updateId: input.update_id,
    senderId: from.id,
    chatId: msg.chat.id,
    callbackId: callback?.id,
    command: start ? "start" : text.trim() === "/help" ? "help" : "other",
    codeHash: start && start[1] ? digest(start[1]) : undefined,
    oversized: text.length > 4096,
  };
}
export type TelegramJob = NonNullable<ReturnType<typeof projectUpdate>>;
