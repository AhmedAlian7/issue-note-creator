FROM node:24-bookworm-slim AS build
WORKDIR /app
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/* \
    && npm install --global pnpm@11.25.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY prisma/schema.prisma ./prisma/schema.prisma
RUN --mount=type=cache,id=warehouse-pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --store-dir /pnpm/store --network-concurrency=8 --fetch-timeout=120000
COPY next.config.ts postcss.config.mjs tsconfig.json prisma.config.ts ./
COPY prisma ./prisma
COPY src ./src
COPY public ./public
COPY deploy/bootstrap-owner.ts ./deploy/bootstrap-owner.ts
COPY scripts/check-client-secrets.mjs ./scripts/
RUN pnpm build
RUN mkdir -p /tmp/playwright-runtime/node_modules \
    && cp -RL node_modules/playwright /tmp/playwright-runtime/node_modules/playwright \
    && cp -RL "$(dirname "$(realpath node_modules/playwright)")/playwright-core" /tmp/playwright-runtime/node_modules/playwright-core

FROM build AS maintenance
COPY scripts/backfill-product-sets.ts scripts/clean-pictures.ts scripts/audit-pictures.ts ./scripts/
CMD ["pnpm", "exec", "prisma", "migrate", "deploy"]

FROM node:24-bookworm-slim AS app-base
WORKDIR /app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000 TZ=Africa/Cairo
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/playwright
COPY --from=build /tmp/playwright-runtime /opt/playwright-runtime
RUN node /opt/playwright-runtime/node_modules/playwright/cli.js install --with-deps --only-shell chromium \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /data/pdfs /data/pictures \
    && chown node:node /data/pdfs /data/pictures
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build /app/src/pdf/assets ./src/pdf/assets
COPY --from=build /app/src/pdf/fonts ./src/pdf/fonts
# Replace the partial packages traced by Next with the complete runtime copies.
RUN rm -rf node_modules/playwright node_modules/playwright-core \
    && ln -s /opt/playwright-runtime/node_modules/playwright node_modules/playwright \
    && ln -s /opt/playwright-runtime/node_modules/playwright-core node_modules/playwright-core
USER node
EXPOSE 3000
CMD ["node", "server.js"]

FROM app-base AS telegram-worker
WORKDIR /worker
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/src ./src
COPY --from=build /app/tsconfig.json /app/package.json ./
COPY scripts/telegram.ts scripts/telegram-export-failures.ts ./scripts/
CMD ["node", "--import", "tsx", "scripts/telegram.ts", "worker"]

FROM app-base AS app
