export async function register() {
  if (
    process.env.NEXT_RUNTIME !== "nodejs" ||
    process.env.NODE_ENV !== "production" ||
    process.env.NEXT_PHASE === "phase-production-build" ||
    process.env.TELEGRAM_MODE !== "webhook" ||
    !process.env.TELEGRAM_BOT_TOKEN
  )
    return;
  const { registerTelegramWebhook } = await import("./server/telegram/webhook");
  await registerTelegramWebhook();
}
