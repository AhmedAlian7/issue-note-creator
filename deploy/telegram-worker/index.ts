import { timingSafeEqual } from "node:crypto";

type Env = {
  TELEGRAM_WEBHOOK_SECRET?: string;
  TELEGRAM_ORIGIN?: string;
};

const path = "/api/telegram/webhook";
const secretHeader = "X-Telegram-Bot-Api-Secret-Token";
const token = /^[A-Za-z0-9_-]{1,256}$/;
const reply = (status: number) =>
  new Response(null, { status, headers: { "Cache-Control": "no-store" } });

const worker = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== path) return reply(404);
    if (request.method !== "POST") return reply(405);

    const expected = env.TELEGRAM_WEBHOOK_SECRET;
    if (!expected || !token.test(expected)) return reply(503);
    const supplied = request.headers.get(secretHeader);
    if (
      !supplied ||
      !token.test(supplied) ||
      supplied.length !== expected.length
    )
      return reply(401);
    const encoder = new TextEncoder();
    if (!timingSafeEqual(encoder.encode(supplied), encoder.encode(expected)))
      return reply(401);

    try {
      if (!env.TELEGRAM_ORIGIN) return reply(503);
      const target = new URL(path, env.TELEGRAM_ORIGIN);
      if (
        target.protocol !== "https:" ||
        target.origin === url.origin ||
        target.username ||
        target.password
      )
        return reply(503);
      const upstream = await fetch(target, {
        method: "POST",
        redirect: "manual",
        headers: {
          [secretHeader]: expected,
          "Content-Type": "application/json",
        },
        body: request.body,
        signal: AbortSignal.timeout(15_000),
      });
      await upstream.body?.cancel();
      // Preserve rejection of invalid bodies and acknowledge an update only
      // after the Node origin has durably accepted it.
      if ([200, 400, 413].includes(upstream.status))
        return reply(upstream.status);
      return reply(503);
    } catch {
      return reply(503);
    }
  },
};

export default worker;
