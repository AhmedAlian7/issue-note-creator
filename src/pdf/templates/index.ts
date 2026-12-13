import type { NoteTemplate } from "@/generated/prisma/enums";
import { noteSchema } from "../note-template";
import { renderArabicPdf } from "../arabic-standard";
import {
  englishPictureSchema,
  renderEnglishPicturePdf,
} from "./english-picture";

export const templates = {
  ARABIC_STANDARD: {
    validator: noteSchema.nullable(),
    render: renderArabicPdf,
  },
  ENGLISH_PICTURE: {
    validator: englishPictureSchema,
    render: renderEnglishPicturePdf,
  },
} satisfies Record<NoteTemplate, unknown>;
