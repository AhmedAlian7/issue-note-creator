import { z } from "zod";

const phrase = z.string().max(300);
const id = z.string().nullable();
const quantity = z.number().min(-2147483648).max(2147483647).nullable();
export const textExtraction = z.strictObject({
  customerId: id,
  customerText: phrase,
  lines: z
    .array(
      z.strictObject({
        spokenText: phrase.min(1),
        productId: id,
        quantity,
        remarks: phrase.nullable(),
        isDestination: z.boolean(),
      }),
    )
    .max(100),
});
export type TextExtraction = z.infer<typeof textExtraction>;

const matchDetails = {
  candidates: z
    .array(
      z.strictObject({
        id: z.string(),
        nameAr: z.string(),
        score: z.number().min(0).max(1),
      }),
    )
    .max(3),
  level: z.enum(["GREEN", "YELLOW", "RED"]),
};
export const parsedDraft = z.strictObject({
  originalText: z.string(),
  customer: z.strictObject({ id, spokenText: phrase, ...matchDetails }),
  lines: z
    .array(
      textExtraction.shape.lines.element.extend({
        ...matchDetails,
        sourceSetId: z.uuid().optional(),
        setGroupId: z.uuid().optional(),
      }),
    )
    .max(100),
  flags: z.strictObject({
    multipleNotesDetected: z.boolean(),
    unknownWordsDetected: z.boolean(),
  }),
});
export type ParsedDraft = z.infer<typeof parsedDraft>;
