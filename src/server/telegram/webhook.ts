import { GrammyError } from "grammy";
import { log } from "../log";
import { telegramClient } from "./api";
import { allowedUpdates } from "./update";

export const telegramConfigured = () => Boolean(process.env.TELEGRAM_BOT_TOKEN);

export async function registerTelegramWebhook() {
  try {
    const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
    if (
      process.env.TELEGRAM_MODE !== "webhook" ||
      !secret ||
      !/^[A-Za-z0-9_-]{1,256}$/.test(secret)
    )
      throw new Error("Invalid webhook configuration");
    const url = new URL(
      "/api/telegram/webhook",
      process.env.TELEGRAM_WEBHOOK_BASE_URL || process.env.APP_BASE_URL,
    );
    if (url.protocol !== "https:" || url.username || url.password)
      throw new Error("Invalid webhook URL");
    // Reapplying the same URL and options also reapplies a rotated secret.
    // Preserve Telegram's pending updates across deployments.
    const ok = await telegramClient(5).setWebhook(url.href, {
      secret_token: secret,
      allowed_updates: [...allowedUpdates],
      max_connections: 1,
      drop_pending_updates: false,
    });
    if (!ok) throw new Error("Webhook registration rejected");
    log.info(
      { telegramWebhook: "registered" },
      "telegram webhook registration",
    );
    return true;
  } catch (error) {
    log.warn(
      {
        telegramWebhook: "failed",
        errorCode: error instanceof GrammyError ? error.error_code : undefined,
      },
      "telegram webhook registration",
    );
    return false;
  }
}

function redact(value: string) {
  for (const secret of [
    process.env.TELEGRAM_BOT_TOKEN,
    process.env.TELEGRAM_WEBHOOK_SECRET,
  ]) {
    if (secret)
      value = value
        .replaceAll(secret, "[redacted]")
        .replaceAll(encodeURIComponent(secret), "[redacted]");
  }
  return value;
}

export async function telegramWebhookInfo() {
  if (!telegramConfigured()) return null;
  try {
    const info = await telegramClient(5).getWebhookInfo();
    return {
      url: redact(info.url ?? ""),
      pendingUpdates: info.pending_update_count,
      lastError: info.last_error_message
        ? redact(info.last_error_message)
        : null,
      lastErrorAt: info.last_error_date
        ? new Date(info.last_error_date * 1000).toISOString()
        : null,
    };
  } catch {
    return null;
  }
}

export async function telegramHealth() {
  if (!telegramConfigured())
    return process.env.TELEGRAM_MODE === "webhook" ||
      process.env.TELEGRAM_MODE === "polling"
      ? "down"
      : "disabled";
  try {
    const bot = await telegramClient(5).getMe();
    return bot.is_bot ? "ok" : "down";
  } catch {
    return "down";
  }
}
