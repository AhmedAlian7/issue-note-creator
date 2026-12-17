import { defineConfig, devices } from "@playwright/test";

const port = 3100;
const baseURL = `http://127.0.0.1:${port}`;
const start = `pnpm exec next start --hostname 127.0.0.1 --port ${port}`;

export default defineConfig({
  testDir: "./tests/e2e",
  // The suite shares a database and one application server.
  workers: 1,
  timeout: 120_000,
  use: {
    ...devices[process.env.E2E_DESKTOP === "1" ? "Desktop Chrome" : "Pixel 7"],
    baseURL,
  },
  webServer: {
    env: {
      IMAGE_STORE: "fake",
      AI_PROVIDER: "fake",
      TELEGRAM_BOT_USERNAME: "warehouse_test_bot",
      TELEGRAM_WEBHOOK_SECRET: "isolated-test-webhook-secret",
      TELEGRAM_BOT_TOKEN: "",
      TELEGRAM_MODE: "webhook",
      SMTP_HOST: "127.0.0.1",
      SMTP_PORT: "1025",
      SMTP_USER: "",
      SMTP_PASS: "",
      MAIL_FROM: "warehouse@example.test",
      SESSION_SECRET: "isolated-playwright-signing-secret",
      HEALTH_SECRET: "isolated-playwright-health-secret",
      CRON_SECRET: "isolated-playwright-cron-secret",
      APP_BASE_URL: baseURL,
    },
    // The production bundles let the service worker serve the shell offline.
    command:
      process.env.E2E_SKIP_BUILD === "1" ? start : `pnpm build && ${start}`,
    url: baseURL,
    timeout: 600_000,
    reuseExistingServer: false,
  },
});
