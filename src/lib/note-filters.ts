import { z } from "zod";
import { id, noteTemplate } from "./inputs";
export const filters = z
  .object({
    template: noteTemplate.optional(),
    q: z.string().trim().max(180).optional(),
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    amended: z.literal("1").optional(),
    customerId: id.optional(),
    productId: id.optional(),
    before: z
      .string()
      .max(160)
      .refine((value) => {
        const [date, key, extra] = value.split("|");
        return (
          z.iso.datetime().safeParse(date).success &&
          !!key &&
          extra === undefined
        );
      })
      .optional(),
    status: z
      .enum(["ALL", "DRAFT", "CONFIRMED", "SUPERSEDED", "VOIDED"])
      .optional(),
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to);
export function normalizeArabic(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\p{M}ـ]/gu, "")
    .replace(/ٱ/g, "ا")
    .replace(/ة/g, "ه")
    .toLowerCase()
    .trim();
}
