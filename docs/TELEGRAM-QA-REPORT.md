# Telegram production QA report

Verification date 2026-12-01, Africa/Cairo.

## Automated checks

| Check | Result |
| --- | --- |
| `pnpm lint` and `pnpm typecheck` | Passed. |
| `pnpm test` | 224 tests passed in 23 files against isolated PostgreSQL 17. |
| PDF visual regression | Both original Word-export comparisons, **Template** and **Sample-972**, passed. The suite also checked pagination and concurrent rendering. |
| Telegram previews | Both RTL text snapshots, the PDF-template PNG comparison and the 100-line image dimension test passed. |
| `pnpm build` | Passed. |
| Playwright desktop | 15 passed. |
| Playwright mobile | 15 passed in the final run. An earlier run needed a retry for an intermittent browser voice-focus assertion. |
| Production dependency audit | Passed after pinning `cross-spawn` to 7.1.0. |

The 23 scenarios in the [manual pilot script](TELEGRAM-QA.md) are covered by a dedicated GitHub Actions job using the real webhook route, PostgreSQL queue and worker with a fake Telegram API. The local simulator passed, including image edits, stale callbacks, webhook redelivery during a slow send, and export of changed and questioned drafts. Playwright was run on Node 24 after Node 22.15 on Windows failed while loading an ExcelJS dependency.

## Production Compose

Compose configuration validation passed with the Telegram profile enabled. The production app image launched Chromium 159.0.8154.6 as its non-root user. Docker's daemon disconnected with an RPC EOF while exporting the Telegram worker image, so full Compose startup remains unverified.

## Cloudflare Workers staging

| Check | Result |
| --- | --- |
| Wrangler bundle | Dry run passed with Wrangler 4.169.1. |
| Local Workers runtime | The webhook returned 405 for GET, 401 for missing and incorrect secrets, and 503 for an unavailable origin. Unit tests also verified successful forwarding and upstream failure handling. |
| Named remote Worker | Deployed to [italian-telegram-bot.anmad-alian689.workers.dev](https://italian-telegram-bot.anmad-alian689.workers.dev). Running Wrangler from a clean directory let OAuth work without loading the repository's Browser Run token. |
| Public webhook intake | `GET` returned 405. A POST without a secret returned 401. A POST with the matching secret and a deliberately invalid update returned 503 during the upstream handoff. |
| Node staging origin | The repository's configured Netlify origin timed out from the workspace. The published Worker also could not verify its handoff to that origin. The deployment guide gives example hostnames and setup instructions for a separate Node consumer. |
| Live Telegram registration | Pending. The polling bot's configuration was preserved while the upstream returned 503. |

## Credential handling

Wrangler's first deployment diff printed a pre-existing plaintext database connection string from the remote Worker. The Worker was redeployed without that unused binding. A metadata-only verification confirmed zero plaintext bindings and three encrypted secrets for Telegram and the origin. The database credential is exposed and rotation is pending approval and coordination with dependent deployments.

## Bot token

The scan checked the configured token and token-shaped strings in tracked and eligible working-tree files and reachable Git history. The configured token had no matches. Two pattern matches were binary JPEG data embedded in existing PDF fixtures. The local polling credential is stored in an ignored `.env` file.

The pilot export records the original message and snapshots from the new migration onward. Older question records can have missing snapshots.

## Live acceptance still pending

- The configured polling bot passed `getMe`. Telegram returned an empty webhook URL, zero pending updates and no last error. The existing bot is still in polling mode.
- Verify a reachable HTTPS Node staging app and its Telegram consumer, then register the published Worker URL and check `getWebhookInfo` after a message.
- Send the example from a linked phone, tap Confirm, open the delivered PDF, and verify the same note number and PDF in the archive. Check Telegram rendering on Android and iPhone.
