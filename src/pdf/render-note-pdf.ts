import type { NoteTemplate } from "@/generated/prisma/enums";
import type { NoteData } from "./note-template";
import { templates } from "./templates";
export { rendererName, type PdfRenderer } from "./arabic-standard";

export async function renderNotePdf(
  data:
    | (Omit<NoteData, "lines"> & {
        template?: NoteTemplate;
        lines: (NoteData["lines"][number] & {
          recipientName?: string | null;
        })[];
      })
    | null,
): Promise<Buffer> {
  const entry = templates[data?.template ?? "ARABIC_STANDARD"];
  return entry.render(entry.validator.parse(data));
}
