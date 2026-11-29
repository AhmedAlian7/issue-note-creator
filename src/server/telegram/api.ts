import { Api, InputFile } from "grammy";

export interface TelegramApi {
  sendMessage(chatId: number, text: string): Promise<unknown>;
  editMessageText(
    chatId: number,
    messageId: number,
    text: string,
  ): Promise<unknown>;
  answerCallbackQuery(id: string, text?: string): Promise<unknown>;
  sendDocument(
    chatId: number,
    bytes: Uint8Array,
    filename: string,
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
    sendMessage: (id, text) => client.sendMessage(id, text),
    editMessageText: (id, messageId, text) =>
      client.editMessageText(id, messageId, text),
    answerCallbackQuery: (id, text) => client.answerCallbackQuery(id, { text }),
    sendDocument: (id, bytes, name) =>
      client.sendDocument(id, new InputFile(bytes, name)),
    getMe: () => client.getMe(),
  };
}
