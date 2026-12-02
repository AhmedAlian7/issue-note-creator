import { GrammyError } from "grammy";
import { afterEach, expect, it, vi } from "vitest";
import { withTelegramRetry } from "@/server/telegram/api";

afterEach(() => {
  vi.useRealTimers();
});

function apiError(error_code: number, retry_after?: number) {
  return new GrammyError(
    "Telegram request failed",
    {
      ok: false,
      error_code,
      description: "test response",
      parameters: { retry_after },
    },
    "sendMessage",
    {},
  );
}

it("honors Telegram's retry_after and backs off for server errors", async () => {
  vi.useFakeTimers();
  const send = vi
    .fn()
    .mockRejectedValueOnce(apiError(429, 3))
    .mockRejectedValueOnce(apiError(503))
    .mockResolvedValueOnce("sent");
  const pending = withTelegramRetry(send);
  await vi.advanceTimersByTimeAsync(2999);
  expect(send).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(send).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(1000);
  await expect(pending).resolves.toBe("sent");
  expect(send).toHaveBeenCalledTimes(3);
});

it("returns permanent Telegram errors without retrying", async () => {
  const error = apiError(403);
  const send = vi.fn().mockRejectedValue(error);
  await expect(withTelegramRetry(send)).rejects.toBe(error);
  expect(send).toHaveBeenCalledTimes(1);
});
