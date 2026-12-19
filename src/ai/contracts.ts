import { z } from "zod";

export type Entry = {
  id: string;
  nameAr: string;
  nameEn?: string | null;
  aliases: string[];
  kind?: "SET" | "PIECE";
  singleLineSet?: boolean;
  components?: import("@/lib/product-sets").SetComponent[];
};
export type Catalog = {
  english?: boolean;
  products: Entry[];
  customers: Entry[];
};
const score = z.number().min(0).max(1);
const phrase = z.string().max(300);
export const extraction = z.strictObject({
  customerId: z.string().nullable(),
  customerText: phrase,
  lines: z
    .array(
      z.strictObject({
        spokenText: phrase.min(1),
        productId: z.string().nullable(),
        quantity: z.number().positive().max(2147483647).nullable(),
        quantityText: phrase.nullable(),
        remarks: phrase.nullable(),
        confidence: score,
      }),
    )
    .max(100),
});
export const pictureExtraction = extraction.extend({
  lines: extraction.shape.lines.element
    .extend({
      recipientName: phrase.nullable(),
    })
    .array()
    .max(100),
});
export const selections = pictureExtraction.extend({
  lines: pictureExtraction.shape.lines.element
    .extend({
      mode: z.enum(["SINGLE", "WHOLE_SET", "COMPONENTS"]),
      componentIds: z.array(z.string()).max(100),
      excludedComponentIds: z.array(z.string()).max(100),
    })
    .array()
    .max(100),
});
export type Selection = z.infer<typeof selections>["lines"][number];
export type Extraction =
  z.infer<typeof extraction> | z.infer<typeof pictureExtraction>;
export const thresholds = z
  .object({ green: score, yellow: score })
  .refine((v) => v.green > v.yellow && v.yellow > 0);
export const defaults = { green: 0.85, yellow: 0.6 };
export const transcriptInput = z.string().trim().min(1).max(12000);
export interface Transcriber {
  transcribe(
    audio: Blob,
    catalog: Catalog,
  ): Promise<{ text: string; tokens: number }>;
}
export interface Extractor<Draft = Extraction> {
  extract(
    text: string,
    catalog: Catalog,
    options?: { signal: AbortSignal; hints: Draft },
  ): Promise<{ draft: Draft; tokens: number }>;
}
export const audioLimit = 10 * 1024 * 1024;
