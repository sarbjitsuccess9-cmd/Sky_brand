# Sky Brand production image.  Build from the repo root:
#   docker build -f deploy/Dockerfile -t sky-brand .
# Multi-stage: dependencies -> build (Next "standalone" output) -> small runtime (no dev tooling, runs as non-root).
# The runtime keeps one copy at roughly 250-400 MB of RAM (see docs/perf/MEMORY.md).

# ---- 1. dependencies ---------------------------------------------------------------------------------------------
FROM node:22-alpine AS deps
WORKDIR /app
RUN apk add --no-cache libc6-compat
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# ---- 2. build ----------------------------------------------------------------------------------------------------
FROM node:22-alpine AS build
WORKDIR /app
RUN apk add --no-cache libc6-compat
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_OUTPUT=standalone
# scripts/build.mjs = `next build --webpack` with a 3 GB heap (give the build machine at least 4 GB RAM or some swap).
RUN node scripts/build.mjs

# ---- 3. runtime --------------------------------------------------------------------------------------------------
FROM node:22-alpine AS runner
WORKDIR /app
RUN apk add --no-cache tini libc6-compat
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    # memory: cap V8's old space and shrink the young generation so several copies fit on one server (override per host)
    NODE_OPTIONS="--max-old-space-size=768 --max-semi-space-size=16" \
    # everything the app writes (uploads + private files) lives under ONE folder: mount a volume here
    STORAGE_DIR=/data/storage

COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
# migrations + small cron helpers (`node scripts/db-migrate.mjs` runs inside the container)
COPY --from=build --chown=node:node /app/db/migrations ./db/migrations
COPY --from=build --chown=node:node /app/db/seeds ./db/seeds
COPY --from=build --chown=node:node /app/scripts/db-migrate.mjs /app/scripts/automation-run.mjs /app/scripts/invoicing-recurring.mjs /app/scripts/cs-retention.mjs /app/scripts/seo-daily.mjs ./scripts/

RUN mkdir -p /data/storage/uploads /data/storage/private && chown -R node:node /data
USER node
VOLUME ["/data/storage"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/api/health?db=0" >/dev/null || exit 1
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "server.js"]
