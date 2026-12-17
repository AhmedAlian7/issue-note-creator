# Deploy on Ubuntu with Docker Compose

Use an Ubuntu 24.04 LTS server with at least 2 vCPUs, 4 GB of RAM and enough disk for photographs, PDFs and two weeks of backups. Use a public domain such as `warehouse.example.com`. Point its DNS A record at the server and add an AAAA record only if IPv6 reaches the server. Open TCP 80 and 443 in the provider firewall and keep SSH accessible. Caddy obtains and renews the TLS certificate. [Caddy HTTPS quick start](https://caddyserver.com/docs/quick-starts/https)

## Install Docker

Connect over SSH and run the following. Docker Compose is installed alongside Docker Engine. [Docker’s Ubuntu installation documentation](https://docs.docker.com/engine/install/ubuntu/)

```bash
sudo apt update
sudo apt install -y ca-certificates curl git openssl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
sudo tee /etc/apt/sources.list.d/docker.sources >/dev/null <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: $(. /etc/os-release && echo "$VERSION_CODENAME")
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
sudo docker compose version
```

## Configure and start

Clone the repository using its Git URL. All remaining commands run from the repository root. Define the helper again after opening a new shell.

```bash
read -rp 'Repository Git URL: ' repo_url
git clone "$repo_url" issue-note-creator
cd issue-note-creator
dc() { sudo docker compose --env-file .env.prod -f docker-compose.prod.yml "$@"; }

umask 077
read -rp 'Public domain, without https://: ' app_domain
test ! -e .env.prod && {
  printf 'APP_DOMAIN=%s\n' "$app_domain"
  for key in POSTGRES_PASSWORD SESSION_SECRET HEALTH_SECRET CRON_SECRET; do
    printf '%s=%s\n' "$key" "$(openssl rand -hex 32)"
  done
  printf 'AI_PROVIDER=groq\n'
} > .env.prod
nano .env.prod
```

| Variable                                           | Value                                                                                                                         |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `APP_DOMAIN`                                       | Public DNS name. Compose sets `APP_BASE_URL` to `https://APP_DOMAIN`.                                                         |
| `POSTGRES_PASSWORD`                                | Generated hex password. The app and database use the same value. Keep this password when restarting an existing database.     |
| `SESSION_SECRET`, `HEALTH_SECRET`, `CRON_SECRET`   | Independent generated values for signed PDFs, readiness checks and the internal report scheduler.                             |
| `GROQ_API_KEY`                                     | Required for voice and typed-text analysis. `TRANSCRIBE_MODEL` and `PARSE_MODEL` can override the defaults in `.env.example`. |
| `MAIL_FROM`                                        | Verified sender address for reports and confirmation emails.                                                                  |
| `RESEND_API_KEY`                                   | Set to enable Resend.                                                                                                         |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | If using SMTP, set the provider details and leave `RESEND_API_KEY` empty. Use port 465 for implicit TLS or 587 for STARTTLS.  |
| `LOG_LEVEL`                                        | Optional Pino level. Defaults to `info`.                                                                                      |

Compose configures the internal PostgreSQL URL, local Chromium, Cairo timezone and PDF volume. PostgreSQL and Next.js stay on the internal network. The migration service applies the schema before the app starts.

```bash
dc config --quiet
dc up -d --build --wait
dc ps
```

Create the first owner once. Enter a private six-digit PIN. The bootstrap command refuses to replace an existing owner.

```bash
read -rp 'Owner username: ' owner_username
read -rp 'Owner name: ' owner_name
read -rsp 'Owner six-digit PIN: ' owner_pin
printf '\n'
printf '%s\n' "$owner_pin" | dc run --rm -T \
  -e "OWNER_USERNAME=$owner_username" -e "OWNER_NAME=$owner_name" \
  migrate pnpm exec tsx deploy/bootstrap-owner.ts
unset owner_pin
```

Open `https://YOUR_DOMAIN/login`. Sign in as owner, add customers and products, then create the keeper and admin accounts with their own PINs. Enable any reports and the optional confirmation email under **إعدادات النظام**. The report container checks the Cairo schedule at each minute boundary. Restart it with `dc restart reports` after updating `deploy/schedule.mjs`.

To check application readiness without copying the monitor secret to the terminal, run the same probe as Compose.

```bash
dc exec -T app node -e 'fetch("http://127.0.0.1:3000/api/health",{headers:{authorization:"Bearer "+process.env.HEALTH_SECRET}}).then(async r=>{console.log(await r.text());process.exit(r.ok?0:1)})'
dc logs --tail=50 app caddy backup reports
```

## Product pictures

Keep `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` in host secrets or the host-only `.env.prod` (mode 600). Never use a public environment prefix or bake credentials into an image. Set `CLOUDINARY_FOLDER` to a dedicated public ID prefix, default `italian-notes/products`. Leave `IMAGE_STORE` unset in production. A missing configuration disables uploads. Apply migrations before serving traffic. The picture availability migration adds flags to ProductImage and IssueNote. Existing PDFs stay unchanged and older placeholders cannot be inferred from them.

Compose mounts the writable `pictures` volume at `IMAGE_CACHE_DIR=/data/pictures` for the app. The node user must own the directory. Without the variable, the service uses `italian-note-pictures` under the OS temp directory. This is a disposable cache of transformed files. New uploads warm it after the response. A cold restore may take longer. Keep the separate `pdfs` volume for issued documents.

Run `dc run --rm --no-deps migrate pnpm images:audit` with the maintenance image and running database. Locally use `pnpm images:audit` with the intended database and Cloudinary settings. The [Admin API](https://cloudinary.com/documentation/admin_api#resources) inventory follows all pages of image uploads under the configured public ID prefix. It checks older IDs outside that prefix separately. JSON `missing` contains row, product and public IDs. `unused` contains public IDs without a row. API failure exits nonzero. Check the account, folder and in-flight uploads before investigating any discrepancy. The audit performs no writes or deletes. The separate cleanup command deletes expired unlinked uploads and must never be used to produce an audit.

### Export and restore originals

The database dump covers ProductImage rows, versions, positions and note history. Cloudinary holds the uploaded originals. Neither the PDF archive nor the picture cache is a substitute for them.

1. Pause catalog edits while taking a matching database backup and export. Use a trusted workstation with [Cloudinary CLI](https://cloudinary.com/documentation/cloudinary_cli) credentials supplied through its protected environment. Check the account and folder mode. For a folder matching the public ID hierarchy, create an empty dated directory and run `cld sync --pull --keep-unique ./pictures-2026-12-16 italian-notes/products`. Substitute the actual path and folder. Use pull only.
2. For dynamic folders where asset folders differ from public IDs, use the Admin API to list image uploads by public ID prefix, following every `next_cursor`. Download each returned original `secure_url` without transformations. Include older prefixes referenced by rows. Keep a manifest of public IDs, versions, formats, file paths and checksums. Compare counts and sample files before encrypting the export and copying it off-host with the matching backup.
3. Restore to an isolated account first. Verify the restored public IDs and versions against the dump. Reuploads can assign new versions. Reconcile changed versions explicitly before switching traffic. Run the inventory again, open an old issued PDF and preview a new note from a cold cache. The inventory checks ID existence only.

## Back up and restore

The backup container writes a PostgreSQL custom-format dump and a PDF archive on startup and every 24 hours, with 14 days of retention. The backup volume is on the same server. Copy completed backup directories off-server. Keep an encrypted copy of `.env.prod` separately.

```bash
dc exec -T backup ls -1 /backups
read -rp 'Backup directory name: ' backup_name
mkdir -m 700 "$backup_name"
dc exec -T backup tar -C "/backups/$backup_name" -cf - database.dump pdfs.tar.gz \
  | tar -xf - -C "./$backup_name"
```

Restore a matching database dump and PDF archive together. The commands below replace the target database and PDF volume contents. Test on a fresh deployment first. On a live server, stop writes and save a separate backup of its current state before restoring.

```bash
(
set -euo pipefail
test -s "./$backup_name/database.dump"
tar -tzf "./$backup_name/pdfs.tar.gz" >/dev/null
dc stop caddy reports backup app telegram-worker
dc up -d --wait db
dc exec -T db pg_restore --list < "./$backup_name/database.dump" >/dev/null
dc run --rm --no-deps backup --once
dc exec -T db dropdb -U issue_notes --if-exists issue_notes
dc exec -T db createdb -U issue_notes -T template0 issue_notes
dc exec -T db pg_restore -U issue_notes -d issue_notes --exit-on-error --single-transaction \
  < "./$backup_name/database.dump"
dc run --rm -T --no-deps --user root --entrypoint sh app -ec \
  'find /data/pdfs -mindepth 1 -maxdepth 1 -exec rm -rf -- {} +; tar -xzf - -C /data/pdfs; chown -R node:node /data/pdfs' \
  < "./$backup_name/pdfs.tar.gz"
dc run --rm migrate
dc up -d --wait
)
```

Open an older note and verify that its PDF downloads. Review the app and backup logs.

## Update

Create and export a fresh backup before building a new revision. Schedule a short maintenance window for schema changes.

```bash
dc run --rm backup --once
git pull --ff-only
dc pull db caddy reports backup
dc up -d --build --wait
dc ps
dc logs --tail=50 app migrate
```

If an update fails after applying a schema migration, restore the pre-update backup against the matching previous Git revision. Avoid `docker compose down -v` during ordinary updates because it deletes the persistent volumes.

## Telegram

Create a bot in **@BotFather** and set its command list to `/new`, `/last`, `/resend`, `/cancel` and `/help`. Use separate bots for staging and production so each environment owns its webhook.

Add these values to the server's private `.env.prod`.

| Variable | Value |
| --- | --- |
| `COMPOSE_PROFILES` | `telegram` enables the supervised Compose worker. Include it in the comma-separated list if other profiles are in use. |
| `TELEGRAM_MODE` | `webhook` on the public HTTPS deployment. |
| `TELEGRAM_BOT_TOKEN` | Token issued by BotFather. Store it only in the private environment file or secret manager. |
| `TELEGRAM_BOT_USERNAME` | Bot username without the leading `@`. |
| `TELEGRAM_WEBHOOK_SECRET` | Independent random secret generated with `openssl rand -hex 32`. Telegram accepts 1–256 letters, digits, underscores or hyphens. |
| `APP_BASE_URL` | Compose derives it from `APP_DOMAIN`. On other hosts, set it explicitly to the public HTTPS app origin. |
| `TELEGRAM_WEBHOOK_BASE_URL` | Optional public HTTPS origin for the webhook when it differs from the web app origin. See [Cloudflare Workers staging](TELEGRAM-CLOUDFLARE.md). |
| `GROQ_API_KEY`, `PARSE_MODEL` | Set both to enable the bot's AI extraction and edits. Use a supported structured-output model. |

Start the stack with `dc up -d --build --wait`. The app registers `/api/telegram/webhook` with Telegram on production startup for message, edited-message and callback updates. Applying the same registration again retains pending updates. The worker handles queued updates and uses the same PostgreSQL database, Chromium and PDF volume as the app. The database role needs permission to create the pg-boss schema on first run.

On a serverless web deployment, supervise `pnpm telegram:worker` on a separate host with the same database and bot credentials. Install Chromium on the worker for image previews and use shared PDF storage. In Telegram settings, the default draft expiry is 30 minutes, the quantity warning threshold is 100 pieces and the preview mode is text. The worker sends one reminder per period of inactivity before a draft expires.

Open **تيليجرام** as an owner or admin. Use **إعادة تسجيل استقبال الرسائل** to register again and check the pending-update count and last delivery error. The equivalent headless commands run inside the worker without entering the token on the command line.

```bash
dc exec -T telegram-worker node --import tsx scripts/telegram.ts set-webhook
dc exec -T telegram-worker node --import tsx scripts/telegram.ts webhook-info
dc logs --tail=100 app telegram-worker caddy
```

From an installed checkout with the same environment, use `pnpm telegram:set-webhook` and `pnpm telegram:webhook-info`. Check that the URL matches the public endpoint, pending updates drain after a chat message, and there are no new delivery errors. Telegram can retain the time and text of an earlier error. The protected health response reports Telegram `getMe` as `ok`, `down` or `disabled`. The app remains ready when PostgreSQL and Chromium are healthy and only Telegram is down. [Telegram Bot API](https://core.telegram.org/bots/api#getwebhookinfo)

### Link or revoke a keeper

On **تيليجرام**, select an active keeper under **إنشاء رابط ربط**. Send the one-time link privately and have the keeper open it within 15 minutes. To revoke Telegram access, select **إلغاء الربط** next to that keeper. The next bot request or old button press must be denied. Revoke the app account separately if the keeper also needs to lose web access.

For local development, use a separate test bot with `TELEGRAM_MODE=polling`, `TELEGRAM_BOT_TOKEN` and `TELEGRAM_BOT_USERNAME` in `.env`. If that test bot currently has a webhook, remove it with `pnpm telegram:delete-webhook`. Apply migrations, start the app and run `pnpm telegram:poll` in a second terminal. [Telegram delivery modes](https://core.telegram.org/bots/faq#getting-updates)

### Rotate the bot token

In **@BotFather**, use `/revoke` for the existing bot, then obtain its replacement token using `/token` if needed. Replace `TELEGRAM_BOT_TOKEN` in `.env.prod`. Recreate both services so they pick up the new environment.

```bash
dc up -d --force-recreate --wait app telegram-worker
dc exec -T telegram-worker node --import tsx scripts/telegram.ts webhook-info
```

Verify the app log shows successful registration and send a private `/help` from a linked keeper. The bot identity and existing links remain valid when rotating the token for the same bot. To rotate the webhook secret, replace `TELEGRAM_WEBHOOK_SECRET` and recreate the app so startup reapplies it.

### Troubleshoot

| Symptom | Check |
| --- | --- |
| Bot not answering | Use a private chat and verify that the keeper link and bot are enabled. Check the health probe's Telegram status and verify the worker is running under the `telegram` profile. |
| Webhook error or rising pending count | Inspect `webhook-info` and Caddy logs. Verify public DNS, TLS and the configured app URL. Re-register with the secret currently loaded by the app. A delivery HTTP 401 points to a secret mismatch. A 503 can indicate that the app cannot enqueue updates in PostgreSQL. |
| Duplicate messages | Verify that only the intended environment uses the bot token. Compare update IDs in the worker log. Repeated delivery of the same update ID is deduplicated. Separate messages about an identical recent note can trigger a duplicate warning. |
| PDF not arriving | Check the worker log and the protected health probe. Verify that the worker has access to Chromium and the app's PDF volume. Use the retry button for a delivery failure or `/resend <number>` for a stored PDF. Check the archive before asking the keeper to submit the note again. |

Run the [Telegram QA script](TELEGRAM-QA.md) on staging before the pilot. During the pilot, export cases where the keeper changed an initial guess or the bot asked for clarification.

```bash
umask 077
dc exec -T telegram-worker node --import tsx scripts/telegram-export-failures.ts > telegram-failures.jsonl
```

On an installed checkout, use `pnpm --silent telegram:export-failures` for the same JSON Lines output. It includes the original message, initial guess, latest result, status and questions. Older records can have missing snapshots. Review corrected phrases for aliases and remove business data before turning examples into fixtures. Keep the raw file outside Git.

## Backfill product sets

After applying the Prisma migration, run `pnpm db:backfill-product-sets` against a database copy to list the product IDs, aliases and catalogue status. Confirm each model's composition with the warehouse. Use the existing IDs for the pieces. Keep the mapping with the deployment records.

The UTF-8 JSON mapping is an array of entries. Each entry has `fields` with `nameAr`, `aliases`, `category` (optional), and an ordered `components` array. Each component contains the existing `pieceId` and the integer `quantity` in one set. Optional `legacyProductIds` lists approved full-set entries to archive. Resolve open drafts that reference those entries and check pending device and Telegram drafts before rollout.

Run `pnpm db:backfill-product-sets <mapping.json> <owner-username>` to validate the mapping and preview the writes in a rolled-back transaction. Once approved, run the same command with `--apply` using the intended deployment database. The script preserves legacy product IDs, refuses collisions and incomplete mappings, and can safely rerun an identical mapping. Compare note counts, historical lines, and stored PDFs on the database copy before applying to production.

On the Compose deployment, rebuild the maintenance image and mount the approved mapping as a read-only file:

```bash
dc build migrate
dc run --rm -v "$PWD/product-sets.json:/tmp/product-sets.json:ro" migrate \
  pnpm db:backfill-product-sets /tmp/product-sets.json owner-username
```
