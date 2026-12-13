import { z } from "zod";
import { imageRoute } from "@/server/images/http";
import { boundedJson } from "@/server/http";
import { suggestNames } from "@/server/images/import";
export const POST = imageRoute("suggest", async (actor, request) => {
  const { nameEn } = z
    .strictObject({ nameEn: z.string().trim().min(1).max(180) })
    .parse(await boundedJson(request, 2048));
  return suggestNames(actor, nameEn);
});
