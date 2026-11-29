import type { Keyboard, TelegramApi } from "@/server/telegram/api";
export class FakeTelegramApi implements TelegramApi {
  messages: { chatId: number; text: string; keyboard?: Keyboard }[] = [];
  callbacks: { id: string; text?: string }[] = [];
  documents: {
    chatId: number;
    bytes: Uint8Array;
    filename: string;
    caption?: string;
  }[] = [];
  photos: {
    chatId: number;
    bytes: Uint8Array;
    keyboard?: Keyboard;
    caption?: string;
  }[] = [];
  async sendMessage(chatId: number, text: string, keyboard?: Keyboard) {
    this.messages.push({ chatId, text, ...(keyboard && { keyboard }) });
    return { message_id: this.messages.length };
  }
  async editMessageText(
    chatId: number,
    messageId: number,
    text: string,
    keyboard?: Keyboard,
  ) {
    const message = this.messages[messageId - 1];
    if (!message || message.chatId !== chatId)
      throw new Error("Unknown fake message");
    message.text = text;
    message.keyboard = keyboard;
  }
  async answerCallbackQuery(id: string, text?: string) {
    this.callbacks.push({ id, text });
  }
  async sendPhoto(
    chatId: number,
    bytes: Uint8Array,
    keyboard?: Keyboard,
    caption?: string,
  ) {
    this.photos.push({ chatId, bytes, keyboard, caption });
    return { message_id: this.messages.length + this.photos.length };
  }
  async sendDocument(
    chatId: number,
    bytes: Uint8Array,
    filename: string,
    caption?: string,
  ) {
    this.documents.push({ chatId, bytes, filename, caption });
  }
  async getMe() {
    return { id: 1, username: "warehouse_test_bot" };
  }
}
