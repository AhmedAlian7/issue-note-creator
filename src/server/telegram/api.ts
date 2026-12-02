import { Api, GrammyError, HttpError, InputFile } from "grammy";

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
  sendPhoto(
    chatId: number,
    bytes: Uint8Array,
    keyboard?: Keyboard,
    caption?: string,
  ): Promise<{ message_id: number }>;
  editPhoto(
    chatId: number,
    messageId: number,
    bytes: Uint8Array,
    keyboard?: Keyboard,
    caption?: string,
  ): Promise<unknown>;
  editPhotoCaption(
    chatId: number,
    messageId: number,
    caption?: string,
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

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const attempts = 3;

function retryAfter(error: unknown) {
  if (!(error instanceof GrammyError) || error.error_code !== 429)
    return undefined;
  const value = error.parameters?.retry_after;
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : undefined;
}

function retryable(error: unknown) {
  if (error instanceof GrammyError) {
    if (error.error_code === 429) return true;
    return error.error_code >= 500;
  }
  return error instanceof HttpError;
}

export async function withTelegramRetry<T>(work: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await work();
    } catch (error) {
      if (attempt + 1 >= attempts || !retryable(error)) throw error;
      const seconds = retryAfter(error);
      const wait = seconds !== undefined ? seconds * 1000 : 500 * 2 ** attempt;
      await sleep(wait);
    }
  }
}

export function telegramClient(timeoutSeconds = 25) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("Missing TELEGRAM_BOT_TOKEN");
  return new Api(token, { timeoutSeconds });
}
export function telegramApi(client = telegramClient()): TelegramApi {
  return {
    sendMessage: (id, text, keyboard) =>
      withTelegramRetry(() =>
        client.sendMessage(
          id,
          text,
          keyboard && { reply_markup: { inline_keyboard: keyboard } },
        ),
      ),
    editMessageText: (id, messageId, text, keyboard = []) =>
      withTelegramRetry(() =>
        client.editMessageText(id, messageId, text, {
          reply_markup: { inline_keyboard: keyboard },
        }),
      ),
    sendPhoto: (id, bytes, keyboard, caption) =>
      withTelegramRetry(() =>
        client.sendPhoto(id, new InputFile(bytes, "preview.png"), {
          caption,
          ...(keyboard && { reply_markup: { inline_keyboard: keyboard } }),
        }),
      ),
    editPhoto: (id, messageId, bytes, keyboard, caption) =>
      withTelegramRetry(() =>
        client.editMessageMedia(
          id,
          messageId,
          {
            type: "photo",
            media: new InputFile(bytes, "preview.png"),
            caption,
          },
          { reply_markup: { inline_keyboard: keyboard ?? [] } },
        ),
      ),
    editPhotoCaption: (id, messageId, caption) =>
      withTelegramRetry(() =>
        client.editMessageCaption(id, messageId, {
          caption,
          reply_markup: { inline_keyboard: [] },
        }),
      ),
    answerCallbackQuery: (id, text) =>
      withTelegramRetry(() => client.answerCallbackQuery(id, { text })),
    sendDocument: (id, bytes, name, caption) =>
      withTelegramRetry(() =>
        client.sendDocument(id, new InputFile(bytes, name), { caption }),
      ),
    getMe: () => withTelegramRetry(() => client.getMe()),
  };
}
