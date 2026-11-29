import { Api, InputFile } from "grammy";

export type Keyboard = { text: string; callback_data: string }[][];

export interface TelegramApi {
  sendMessage(
    chatId: number,
    text: string,
    keyboard?: Keyboard,
  ): Promise<{ message_id: number }>;
  editMessageText(
    chatId: number,
    messageId: number,
    text: string,
    keyboard?: Keyboard,
  ): Promise<unknown>;
  answerCallbackQuery(id: string, text?: string): Promise<unknown>;
  sendDocument(
    chatId: number,
    bytes: Uint8Array,
    filename: string,
    caption?: string,
  ): Promise<unknown>;
  getMe(): Promise<{ id: number; username?: string }>;
}

export function telegramClient() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("Missing TELEGRAM_BOT_TOKEN");
  return new Api(token);
}
export function telegramApi(client = telegramClient()): TelegramApi {
  return {
    sendMessage: (id, text, keyboard) =>
      client.sendMessage(
        id,
        text,
        keyboard && { reply_markup: { inline_keyboard: keyboard } },
      ),
    editMessageText: (id, messageId, text, keyboard = []) =>
      client.editMessageText(id, messageId, text, {
        reply_markup: { inline_keyboard: keyboard },
      }),
    answerCallbackQuery: (id, text) => client.answerCallbackQuery(id, { text }),
    sendDocument: (id, bytes, name, caption) =>
      client.sendDocument(id, new InputFile(bytes, name), { caption }),
    getMe: () => client.getMe(),
  };
}
