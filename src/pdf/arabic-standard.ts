import { renderHtmlPdf } from "./html-pdf";
import { noteTemplate, type NoteData } from "./note-template";

export { rendererName, type PdfRenderer } from "./html-pdf";

export function renderArabicPdf(data: NoteData | null): Promise<Buffer> {
  return renderHtmlPdf((inlineFonts) => noteTemplate(data, inlineFonts));
}
