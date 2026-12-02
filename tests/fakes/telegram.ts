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
    id: number;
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
    const id = 1_000_000 + this.photos.length;
    this.photos.push({ id, chatId, bytes, keyboard, caption });
    return { message_id: id };
  }
  async editPhoto(
    chatId: number,
    id: number,
    bytes: Uint8Array,
    keyboard?: Keyboard,
    caption?: string,
  ) {
    const photo = this.photos.find(
      (photo) => photo.id === id && photo.chatId === chatId,
    );
    if (!photo) throw new Error("Unknown fake photo");
    Object.assign(photo, { bytes, keyboard, caption });
  }
  async editPhotoCaption(chatId: number, id: number, caption?: string) {
    const photo = this.photos.find(
      (photo) => photo.id === id && photo.chatId === chatId,
    );
    if (!photo) throw new Error("Unknown fake photo");
    Object.assign(photo, { caption, keyboard: undefined });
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
