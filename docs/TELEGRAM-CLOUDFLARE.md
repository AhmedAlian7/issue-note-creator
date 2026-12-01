# Telegram staging on Cloudflare Workers

The Wrangler project in `deploy/telegram-worker` targets the existing **italian-telegram-bot** Worker on its account's free `workers.dev` hostname. It authenticates `POST /api/telegram/webhook` and forwards the update to the existing app intake. It returns HTTP 200 after that intake has accepted the update in PostgreSQL. An unavailable or misconfigured origin returns 503 so Telegram can retry.

## Runtime and persistence

The Node app and Telegram consumer continue to own keeper authorization, parsing, conversation state, per-chat ordering, deduplication, confirmation and PDF delivery. PostgreSQL remains the source of truth. The Cloudflare entry point runs as a small HTTPS ingress without its own database or copy of the conversation logic.

The existing consumer supervises a pg-boss PostgreSQL queue in a long-running process. It also uses Playwright's local Chromium launcher for previews. Workers provides a Node compatibility layer with a child-process stub, and Workers Free has a 10 ms HTTP CPU budget. To use this Worker, keep an HTTPS Node app and its Telegram consumer running for staging. Browser Run is the app's existing remote option for final PDF rendering. [Node.js compatibility](https://developers.cloudflare.com/workers/runtime-apis/nodejs/) · [Workers limits](https://developers.cloudflare.com/workers/platform/limits/)

## Configure and deploy

1. In the intended Cloudflare account, use an OAuth-authenticated Wrangler shell. Run remote commands from a directory without the app's `.env` so the Browser Run API token cannot override Wrangler OAuth. Check access with `npx wrangler whoami` and `npx wrangler deployments list --name italian-telegram-bot`.
2. Confirm that the Node staging app's protected `/api/telegram/webhook` is deployed, the PostgreSQL migrations are applied, and its Telegram worker is consuming updates. Use a staging bot and staging data.
3. Set the Worker secrets through Wrangler's prompts. `TELEGRAM_ORIGIN` is the Node app's HTTPS origin. `TELEGRAM_WEBHOOK_SECRET` must match the secret configured on that app. In the commands below, set `WORKER_CONFIG` to the absolute path of `deploy/telegram-worker/wrangler.toml`.

```sh
npx wrangler secret put TELEGRAM_ORIGIN --config "$WORKER_CONFIG"
npx wrangler secret put TELEGRAM_WEBHOOK_SECRET --config "$WORKER_CONFIG"
npx wrangler deploy --config "$WORKER_CONFIG"
```

The Worker requires those two secrets. The Node app and consumer use their existing secret store for the bot token, database and rendering credentials. Wrangler removes dashboard plaintext variables on deploy and preserves encrypted secrets. Check binding names and types before deployment and suppress unfiltered configuration diffs if the dashboard previously stored sensitive values as variables. Keep the app's `APP_BASE_URL` on its own origin and set `TELEGRAM_WEBHOOK_BASE_URL` to the HTTPS Worker origin printed by Wrangler. This also makes app startup and the admin re-registration action register the Worker URL. [Wrangler configuration](https://developers.cloudflare.com/workers/wrangler/configuration/) · [Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/)

## Register and verify

With the staging app and consumer running, use the Telegram admin action or run `pnpm telegram:set-webhook` with the staging configuration. `pnpm telegram:webhook-info` should show the Worker URL ending in `/api/telegram/webhook`. Check that pending updates drain and the error date stays clear after a message.

Run the [manual pilot script](TELEGRAM-QA.md) from a linked staging phone. Verify the authorization, PDF delivery and archive entry, then check duplicate handling by tapping Confirm twice. Save the note number, Worker URL and webhook status in the [QA report](TELEGRAM-QA-REPORT.md).
