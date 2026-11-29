import type { TelegramApi } from "@/server/telegram/api";
export class FakeTelegramApi implements TelegramApi {
  messages: { chatId: number; text: string }[] = [];
  callbacks: { id: string; text?: string }[] = [];
  documents: { chatId: number; bytes: Uint8Array; filename: string }[] = [];
  async sendMessage(chatId: number, text: string) {
    this.messages.push({ chatId, text });
  }
  async editMessageText(chatId: number, messageId: number, text: string) {
    const message = this.messages[messageId - 1];
    if (!message || message.chatId !== chatId)
      throw new Error("Unknown fake message");
    message.text = text;
  }
  async answerCallbackQuery(id: string, text?: string) {
    this.callbacks.push({ id, text });
  }
  async sendDocument(chatId: number, bytes: Uint8Array, filename: string) {
    this.documents.push({ chatId, bytes, filename });
  }
  async getMe() {
    return { id: 1, username: "warehouse_test_bot" };
  }
}
