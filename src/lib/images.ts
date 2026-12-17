import { z } from "zod";
import { id } from "./inputs";
export const maxBytes = 10 * 1024 * 1024;
export const imageMime = z.enum(["image/png", "image/jpeg", "image/webp"]);
export const signing = z.strictObject({
  bytes: z.int().min(1).max(maxBytes),
  mime: imageMime,
  replaceId: id.optional(),
});
export const confirmation = z.strictObject({
  publicId: z.string().min(1).max(255),
  version: z.int().positive().max(2147483647),
});
export const ordering = z.strictObject({ ids: z.array(id).min(1).max(3) });
export const imageSize = z.strictObject({
  width: z.int().positive().max(2000),
  height: z.int().positive().max(2000),
});
export type Size = z.infer<typeof imageSize>;
export type Picture = {
  id: string;
  url: string;
  width: number;
  height: number;
};
export type Upload = {
  url: string;
  fields: Record<string, string>;
  publicId: string;
  maxBytes: number;
  fake: boolean;
};
export function normalizedFile(value: string) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\.(png|jpe?g|webp)$/i, "")
    .replace(/[\s_\p{Pd}]+/gu, "");
}
export type ImportProduct = {
  printedNames?: string[];
  id: string;
  displayName: string;
  pictureFileName: string | null;
  count: number;
};
export function matchFile(file: string, products: ImportProduct[]) {
  const key = normalizedFile(file);
  return products.filter(
    (p) =>
      key &&
      [p.displayName, p.pictureFileName, ...(p.printedNames ?? [])].some(
        (n) => n && normalizedFile(n) === key,
      ),
  );
}
export type CsvRow = {
  displayName: string;
  aliases: string[];
  pictureFileName?: string;
  action: "create" | "update";
};
