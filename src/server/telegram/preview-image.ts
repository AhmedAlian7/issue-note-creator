import type { ParsedDraft } from "@/ai/text";
import type { NoteData } from "@/pdf/note-template";
import { noteTemplate } from "@/pdf/note-template";
import { renderImageWithChromium } from "@/pdf/chromium";
import { customerName, previewDate, productName } from "./preview";

export function renderPreviewPng(
  note: ParsedDraft,
  now: number,
  company?: NoteData["company"],
) {
  return renderImageWithChromium(
    noteTemplate({
      number: null,
      date: previewDate.format(now),
      company,
      customerName: customerName(note),
      lines: note.lines.map((line) => ({
        productName: productName(line),
        quantity: line.quantity!,
        remarks: line.remarks,
      })),
    }),
  );
}
