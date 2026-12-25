#!/bin/bash
set -euo pipefail
cd /home/container
umask 077
export HOME=$PWD TZ=Africa/Cairo NEXT_TELEMETRY_DISABLED=1
export PORT=$SERVER_PORT HOSTNAME=0.0.0.0 PDF_RENDERER=playwright
export TMPDIR="$HOME/tmp" TMP="$HOME/tmp" TEMP="$HOME/tmp" REQUIRE_PROVISIONED_PIN=true
export PATH="$HOME/tools/node_modules/node-linux-x64/bin:$HOME/tools/node_modules/.bin:$PATH"
mkdir -p tmp
test -f app-login/.ready
chmod 700 private
chmod 600 private/neon-url
for secret in SESSION_SECRET HEALTH_SECRET CRON_SECRET; do
  test -s "private/$secret"
  export "$secret=$(cat private/$secret)"
done
DATABASE_URL=$(tr -d '\r\n' < private/neon-url)
APP_BASE_URL=$(tr -d '\r\n' < private/origin)
test -n "$DATABASE_URL"
test -n "$APP_BASE_URL"
export DATABASE_URL APP_BASE_URL NODE_ENV=production
# Keep PDFs in the shared database. The existing site's report timer owns delivery.
unset PDF_STORAGE_DIR
exec node altare.mjs
