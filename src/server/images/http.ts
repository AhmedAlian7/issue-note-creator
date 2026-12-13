import { z } from "zod";
import { id } from "@/lib/inputs";
import { ar } from "@/lib/i18n";
import { apiRoute } from "../http";
import { currentUser } from "../session";
import { allowed, type Actor } from "../permissions";
import { PictureError } from "./store";
export function imageRoute(
  name: string,
  work: (actor: Actor, request: Request, productId: string) => Promise<unknown>,
) {
  return apiRoute(
    "images." + name,
    async (request: Request, context: { params: Promise<{ id?: string }> }) => {
      const actor = await currentUser();
      if (!actor || !allowed(actor.role, "product.manage"))
        return Response.json(
          { error: ar.denied },
          { status: actor ? 403 : 401 },
        );
      try {
        const productId =
          name === "import" || name === "suggest"
            ? ""
            : id.parse((await context.params).id);
        return Response.json(await work(actor, request, productId));
      } catch (error) {
        if (error instanceof PictureError)
          return Response.json(
            { error: error.message },
            { status: error.status },
          );
        if (error instanceof z.ZodError)
          return Response.json({ error: ar.images.invalid }, { status: 400 });
        throw error;
      }
    },
  );
}
