import type { NoteTemplate } from "@/generated/prisma/enums";
import { noteSchema, type NoteData } from "../note-template";
import { renderArabicPdf } from "../arabic-standard";
import { z } from "zod";

const englishSchema = noteSchema.extend({
  lines: noteSchema.shape.lines.element
    .extend({ recipientName: z.string().nullish() })
    .array()
    .min(1),
});
export const templates = {
  ARABIC_STANDARD: {
    validator: noteSchema.nullable(),
    render: renderArabicPdf,
  },
  ENGLISH_PICTURE: {
    validator: englishSchema,
    render: async (): Promise<Buffer> => {
      throw new Error("ENGLISH_PICTURE PDF renderer is not implemented yet");
    },
  },
} satisfies Record<
  NoteTemplate,
  { validator: z.ZodType; render: (data: NoteData | null) => Promise<Buffer> }
>;
