import { z } from "zod";
import { extraction, pictureExtraction } from "./contracts";
import { id } from "@/lib/inputs";

export const editContext = z.strictObject({
  customerId: id.nullable(),
  lines: z
    .array(
      z.strictObject({
        key: id,
        productId: id.nullable(),
        spokenText: z.string().max(300),
        quantity: z.number().nonnegative().max(2147483647),
        remarks: z.string().max(300),
      }),
    )
    .max(500),
});
export type EditContext = z.infer<typeof editContext>;
function editSchema<
  T extends
    | typeof extraction.shape.lines.element
    | typeof pictureExtraction.shape.lines.element,
>(line: T) {
  return z.strictObject({
    operations: z
      .array(
        z.union([
          z.strictObject({
            op: z.literal("setQuantity"),
            key: z.string(),
            quantity: z.number().positive().max(2147483647),
          }),
          z.strictObject({ op: z.literal("removeLine"), key: z.string() }),
          z.strictObject({
            op: z.literal("changeProduct"),
            key: z.string(),
            spokenText: z.string().trim().min(1).max(300),
            productId: id.nullable(),
          }),
          z.strictObject({
            op: z.literal("setRemarks"),
            key: z.string().nullable(),
            remarks: z.string().trim().max(300),
          }),
          z.strictObject({
            op: z.literal("changeCustomer"),
            customerId: z.string(),
          }),
          z.strictObject({
            op: z.literal("addLine"),
            line,
          }),
        ]),
      )
      .max(100),
  });
}
export const edits = editSchema(extraction.shape.lines.element);
export const pictureEdits = editSchema(pictureExtraction.shape.lines.element);
