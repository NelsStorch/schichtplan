# syntax=docker/dockerfile:1
FROM node:26-alpine AS base
WORKDIR /app
RUN apk add --no-cache libc6-compat

# 1. Install dependencies (Workspaces cached via Lockfile)
FROM base AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/i18n/package.json ./packages/i18n/
COPY packages/shared/package.json ./packages/shared/
COPY packages/ui/package.json ./packages/ui/
COPY apps/backend/package.json ./apps/backend/
COPY apps/landing/package.json ./apps/landing/
COPY apps/login/package.json ./apps/login/
COPY apps/web/package.json ./apps/web/
COPY apps/admin/package.json ./apps/admin/
RUN --mount=type=cache,target=/root/.npm npm ci

# 2. Development target (for docker-compose.dev.yml)
FROM base AS development
WORKDIR /app
COPY --from=dependencies /app/node_modules ./node_modules
COPY packages/i18n ./packages/i18n
COPY packages/shared ./packages/shared
COPY packages/ui ./packages/ui
COPY apps/landing ./apps/landing
WORKDIR /app/apps/landing
EXPOSE 3001
CMD ["npm", "run", "dev"]

# 3. Build target
FROM base AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# Optionale Web-Statistik: Ursprung landet beim Build in der Content-Security-Policy (next.config.ts)
ARG UMAMI_SCRIPT_URL=""
ENV UMAMI_SCRIPT_URL=$UMAMI_SCRIPT_URL
ARG APP_REVISION=""
ENV APP_REVISION=$APP_REVISION
COPY package.json package-lock.json ./
COPY --from=dependencies /app/node_modules ./node_modules
COPY packages/i18n ./packages/i18n
COPY packages/shared ./packages/shared
COPY packages/ui ./packages/ui
COPY apps/landing ./apps/landing
# Sprachpaket (Kataloge, Sprachermittlung) zuerst, unabhängig von shared
WORKDIR /app/packages/i18n
RUN npm run build
WORKDIR /app/packages/shared
RUN npm run build
WORKDIR /app/apps/landing
RUN --mount=type=cache,target=/app/apps/landing/.next/cache npm run build

# 4. Production runner
FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3001
ENV HOSTNAME="0.0.0.0"

# standalone enthaelt bereits die per Tracing benoetigten node_modules
COPY --from=builder /app/apps/landing/.next/standalone ./
COPY --from=builder /app/apps/landing/.next/static ./.next/static
COPY --from=builder /app/apps/landing/public ./public
COPY --from=builder /app/apps/landing/.next/static ./apps/landing/.next/static
COPY --from=builder /app/apps/landing/public ./apps/landing/public

EXPOSE 3001

HEALTHCHECK --interval=10s --timeout=3s --retries=5 \
  CMD node -e "fetch('http://localhost:3001/api/health').then(r => r.ok ? process.exit(0) : process.exit(1)).catch(() => process.exit(1))"

CMD ["node", "apps/landing/server.js"]
