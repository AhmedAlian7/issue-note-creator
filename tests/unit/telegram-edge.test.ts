import { afterEach, expect, it, vi } from "vitest";
import worker from "../../deploy/telegram-worker/index";

const webhook = "/api/telegram/webhook";
const secretHeader = "X-Telegram-Bot-Api-Secret-Token";
const env = {
  TELEGRAM_ORIGIN: "https://origin.example.test",
  TELEGRAM_WEBHOOK_SECRET: "fixture-secret",
};
const request = (secret?: string, path = webhook) =>
  new Request("https://italian-telegram-bot.example.workers.dev" + path, {
    method: "POST",
    headers: secret ? { [secretHeader]: secret, Cookie: "unused" } : {},
    body: JSON.stringify({ update_id: 1 }),
  });

afterEach(() => vi.unstubAllGlobals());

it("authorizes only the webhook route and compares the Telegram secret", async () => {
  const upstream = vi.fn();
  vi.stubGlobal("fetch", upstream);
  expect((await worker.fetch(request(), env)).status).toBe(401);
  expect((await worker.fetch(request("fixture-secrex"), env)).status).toBe(401);
  expect(
    (await worker.fetch(request("fixture-secret", "/other"), env)).status,
  ).toBe(404);
  expect(upstream).not.toHaveBeenCalled();
});

it("forwards the original update to the existing intake without unrelated headers", async () => {
  const upstream = vi.fn(async (url: URL, init: RequestInit) => {
    expect(url.href).toBe(env.TELEGRAM_ORIGIN + webhook);
    expect(init.headers).toEqual({
      [secretHeader]: env.TELEGRAM_WEBHOOK_SECRET,
      "Content-Type": "application/json",
    });
    expect(await new Response(init.body).json()).toEqual({ update_id: 1 });
    return new Response(null, { status: 200 });
  });
  vi.stubGlobal("fetch", upstream);
  expect((await worker.fetch(request("fixture-secret"), env)).status).toBe(200);
  expect(upstream).toHaveBeenCalledOnce();
});

it("requests Telegram redelivery when the origin rejects the handoff or is unreachable", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockRejectedValueOnce(new Error("origin unavailable")),
  );
  expect((await worker.fetch(request("fixture-secret"), env)).status).toBe(503);
  expect((await worker.fetch(request("fixture-secret"), env)).status).toBe(503);
  expect(
    (
      await worker.fetch(request("fixture-secret"), {
        ...env,
        TELEGRAM_ORIGIN: "http://origin.example.test",
      })
    ).status,
  ).toBe(503);
});

it("preserves the origin's rejection of an invalid or oversized payload", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 400 }))
      .mockResolvedValueOnce(new Response(null, { status: 413 })),
  );
  expect((await worker.fetch(request("fixture-secret"), env)).status).toBe(400);
  expect((await worker.fetch(request("fixture-secret"), env)).status).toBe(413);
});
