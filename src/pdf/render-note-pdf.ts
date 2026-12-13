import type { NoteData } from "./note-template";
import type { EnglishPictureData } from "./templates/english-picture";
import { templates } from "./templates";
export { rendererName, type PdfRenderer } from "./arabic-standard";
export { renderEnglishPicturePdf } from "./templates/english-picture";

export async function renderNotePdf(
  data:
    | (NoteData & { template?: "ARABIC_STANDARD" })
    | (EnglishPictureData & { template: "ENGLISH_PICTURE" })
    | null,
): Promise<Buffer> {
  if (data?.template === "ENGLISH_PICTURE")
    return templates.ENGLISH_PICTURE.render(data);
  const entry = templates.ARABIC_STANDARD;
  return entry.render(entry.validator.parse(data));
}
