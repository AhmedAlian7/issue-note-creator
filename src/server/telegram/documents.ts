import { ar } from "@/lib/i18n";
import { noteNumberText } from "@/lib/inputs";
import {
  issuedNoteById,
  issuedNoteByNumber,
  recentIssuedNotes,
} from "../notes";
import { readPdf, type PdfTarget } from "../pdf-storage";
import type { Actor } from "../permissions";
import type { TelegramApi } from "./api";

const t = ar.telegram;
type IssuedNote = PdfTarget & {
  number: number | null;
  customer: { nameAr: string };
};

export async function sendNotePdf(
  api: TelegramApi,
  chatId: number,
  note: IssuedNote,
) {
  const bytes = await readPdf(note);
  if (!bytes || !note.number) return false;
  await api.sendDocument(
    chatId,
    bytes,
    `issue-note-${note.number}.pdf`,
    t.pdfCaption(note.number, note.customer.nameAr),
  );
  return true;
}

export async function listRecent(
  api: TelegramApi,
  chatId: number,
  actor: Actor,
) {
  const notes = await recentIssuedNotes(actor);
  if (!notes.length) return api.sendMessage(chatId, t.lastEmpty);
  return api.sendMessage(
    chatId,
    t.lastTitle,
    notes.flatMap((note) =>
      note.number
        ? [
            [
              {
                text: t.pdfCaption(note.number, note.customer.nameAr),
                callback_data: `pdf:${note.id}`,
              },
            ],
          ]
        : [],
    ),
  );
}

export async function resend(
  api: TelegramApi,
  chatId: number,
  actor: Actor,
  input: string,
  byId = false,
) {
  const number = noteNumberText.safeParse(input);
  if (!byId && !number.success) return api.sendMessage(chatId, t.resendUsage);
  const note = byId
    ? await issuedNoteById(actor, input)
    : await issuedNoteByNumber(actor, number.data!);
  try {
    if (note && (await sendNotePdf(api, chatId, note))) return;
  } catch {
    return api.sendMessage(chatId, t.resendFailed);
  }
  return api.sendMessage(chatId, t.resendMissing);
}
