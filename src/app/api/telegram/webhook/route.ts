import { timingSafeEqual } from "node:crypto";
import { boundedBlob, InputFailure } from "@/server/voice-body";
import { updateInput } from "@/server/telegram/update";
import { acceptUpdate } from "@/server/telegram/queue";
export async function POST(request: Request) {
  const expected = Buffer.from(process.env.TELEGRAM_WEBHOOK_SECRET ?? "");
  const actual = Buffer.from(
    request.headers.get("X-Telegram-Bot-Api-Secret-Token") ?? "",
  );
  if (
    !expected.length ||
    expected.length !== actual.length ||
    !timingSafeEqual(expected, actual)
  )
    return new Response(null, { status: 401 });
  if (process.env.TELEGRAM_MODE === "polling")
    return new Response(null, { status: 404 });
  let json: unknown;
  try {
    json = JSON.parse(await (await boundedBlob(request, 64 * 1024)).text());
  } catch (e) {
    return new Response(null, {
      status: e instanceof InputFailure ? e.status : 400,
    });
  }
  const result = updateInput.safeParse(json);
  if (!result.success) return new Response(null, { status: 400 });
  try {
    await acceptUpdate(result.data);
  } catch {
    return new Response(null, { status: 503 });
  }
  return new Response(null, { status: 200 });
}
