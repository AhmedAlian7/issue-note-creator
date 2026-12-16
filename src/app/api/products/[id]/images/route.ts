import { z } from "zod";
import { id } from "@/lib/inputs";
import { confirmation, ordering, maxBytes } from "@/lib/images";
import { after } from "next/server";
import {
  confirmUpload,
  editPictures,
  fakeUpload,
  warmPicture,
} from "@/server/images";
import { imageRoute } from "@/server/images/http";
import { boundedJson } from "@/server/http";
import { boundedBlob } from "@/server/voice-body";
export const POST = imageRoute("confirm", async (actor, request, key) => {
  const input = confirmation.parse(await boundedJson(request, 1024));
  const result = await confirmUpload(actor, key, input);
  after(() => warmPicture(input.publicId));
  return result;
});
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
