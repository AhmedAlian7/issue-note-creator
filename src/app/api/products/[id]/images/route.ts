import { z } from "zod";
import { id } from "@/lib/inputs";
import { confirmation, ordering, maxBytes } from "@/lib/images";
import { confirmUpload, editPictures, fakeUpload } from "@/server/images";
import { imageRoute } from "@/server/images/http";
import { boundedJson } from "@/server/http";
import { boundedBlob } from "@/server/voice-body";
export const POST = imageRoute("confirm", async (actor, request, key) =>
  confirmUpload(
    actor,
    key,
    confirmation.parse(await boundedJson(request, 1024)),
  ),
);
export const PATCH = imageRoute("order", async (actor, request, key) =>
  editPictures(actor, key, ordering.parse(await boundedJson(request, 1024))),
);
export const DELETE = imageRoute("delete", async (actor, request, key) =>
  editPictures(
    actor,
    key,
    z.strictObject({ remove: id }).parse(await boundedJson(request, 1024)),
  ),
);
export const PUT = imageRoute("fixture", async (actor, request, key) =>
  fakeUpload(
    actor,
    key,
    id.parse(request.headers.get("x-image-ticket")),
    Buffer.from(await (await boundedBlob(request, maxBytes)).arrayBuffer()),
  ),
);
