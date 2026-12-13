import { z } from "zod";
import { imageRoute } from "@/server/images/http";
import { boundedJson } from "@/server/http";
import { importProducts } from "@/server/images/import";
const input = z.strictObject({
  csv: z.string().min(1).max(1000000),
  approval: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
});
export const POST = imageRoute("import", async (actor, request) => {
  const { csv, approval } = input.parse(
    await boundedJson(request, 2 * 1024 * 1024),
  );
  return importProducts(actor, csv, approval);
});
