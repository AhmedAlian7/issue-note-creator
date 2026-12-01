import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { register } from "@/instrumentation";
import {
  registerTelegramWebhook,
  telegramHealth,
  telegramWebhookInfo,
} from "@/server/telegram/webhook";

const calls = vi.hoisted(() => ({
  setWebhook: vi.fn(),
  getWebhookInfo: vi.fn(),
  getMe: vi.fn(),
}));
vi.mock("@/server/telegram/api", () => ({ telegramClient: () => calls }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("TELEGRAM_MODE", "webhook");
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "mock-token");
  vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", "mock-secret");
  vi.stubEnv("TELEGRAM_WEBHOOK_BASE_URL", "");
  vi.stubEnv("APP_BASE_URL", "https://warehouse.example.test/");
});
afterEach(() => vi.unstubAllEnvs());

it("registers idempotently while retaining pending updates", async () => {
  calls.setWebhook.mockResolvedValue(true);
  expect(await registerTelegramWebhook()).toBe(true);
  expect(await registerTelegramWebhook()).toBe(true);
  const options = {
    secret_token: "mock-secret",
    allowed_updates: ["message", "edited_message", "callback_query"],
    max_connections: 1,
    drop_pending_updates: false,
  };
  expect(calls.setWebhook.mock.calls).toEqual(
    Array.from({ length: 2 }, () => [
      "https://warehouse.example.test/api/telegram/webhook",
      options,
    ]),
  );
  vi.stubEnv("APP_BASE_URL", "http://localhost:3000");
  expect(await registerTelegramWebhook()).toBe(false);
  expect(calls.setWebhook).toHaveBeenCalledTimes(2);
});

it("runs registration at production Node startup, outside the build", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_RUNTIME", "nodejs");
  vi.stubEnv("NEXT_PHASE", "phase-production-build");
  await register();
  expect(calls.setWebhook).not.toHaveBeenCalled();
  vi.stubEnv("NEXT_PHASE", "phase-production-server");
  calls.setWebhook.mockResolvedValue(true);
  await register();
  expect(calls.setWebhook).toHaveBeenCalledOnce();
});

it("registers an edge webhook without changing the web app origin", async () => {
  vi.stubEnv("TELEGRAM_WEBHOOK_BASE_URL", "https://bot.example.workers.dev");
  calls.setWebhook.mockResolvedValue(true);
  expect(await registerTelegramWebhook()).toBe(true);
  expect(calls.setWebhook).toHaveBeenCalledWith(
    "https://bot.example.workers.dev/api/telegram/webhook",
    expect.any(Object),
  );
});

it("exposes pending work and the last delivery error with secrets redacted", async () => {
  calls.getWebhookInfo.mockResolvedValue({
    url: "https://warehouse.example.test/api/telegram/webhook",
    pending_update_count: 7,
    last_error_message: "Error using mock-token and mock-secret",
    last_error_date: 3600,
  });
  expect(await telegramWebhookInfo()).toMatchObject({
    pendingUpdates: 7,
    lastError: "Error using [redacted] and [redacted]",
    lastErrorAt: "1970-01-01T01:00:00.000Z",
  });
});

it("distinguishes a responding bot, an outage and an unconfigured service", async () => {
  calls.getMe.mockResolvedValueOnce({ is_bot: true });
  expect(await telegramHealth()).toBe("ok");
  calls.getMe.mockRejectedValueOnce(new Error("unavailable"));
  expect(await telegramHealth()).toBe("down");
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
  vi.stubEnv("TELEGRAM_MODE", "");
  expect(await telegramHealth()).toBe("disabled");
});
