import { signUpload } from "@/server/images";
import { imageRoute } from "@/server/images/http";
import { boundedJson } from "@/server/http";
import { signing } from "@/lib/images";
export const POST = imageRoute("sign", async (actor, request, id) =>
  signUpload(actor, id, signing.parse(await boundedJson(request, 1024))),
);
