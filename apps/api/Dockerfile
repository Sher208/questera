# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /workspace

FROM base AS dependencies
RUN npm install --global pnpm@12.23.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/contracts/package.json packages/contracts/
COPY packages/observability/package.json packages/observability/
RUN pnpm install --frozen-lockfile

FROM dependencies AS migration
COPY apps/api/prisma.config.ts apps/api/
COPY apps/api/prisma apps/api/prisma
USER node
WORKDIR /workspace/apps/api
CMD ["node", "node_modules/prisma/build/index.js", "migrate", "deploy"]

FROM migration AS build
USER root
WORKDIR /workspace
COPY apps/api apps/api
COPY packages/contracts packages/contracts
COPY packages/observability packages/observability
RUN pnpm prepare:workspace && pnpm --filter @questera/api build
COPY scripts/api-sourcemaps.mjs scripts/api-sourcemaps.mjs
ARG SENTRY_ORG
ARG SENTRY_PROJECT
ARG SENTRY_RELEASE
RUN --mount=type=secret,id=sentry_auth_token node scripts/api-sourcemaps.mjs

FROM base AS production-dependencies
RUN npm install --global pnpm@12.23.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/contracts/package.json packages/contracts/
COPY packages/observability/package.json packages/observability/
COPY --from=build /workspace/packages/contracts/dist packages/contracts/dist
COPY --from=build /workspace/packages/observability/dist packages/observability/dist
COPY packages/contracts/tsconfig.json packages/contracts/
COPY --from=build /workspace/apps/api/dist apps/api/dist
RUN pnpm install --prod --frozen-lockfile --filter @questera/api...

FROM base AS runtime
ARG SENTRY_RELEASE
ENV NODE_ENV=production SENTRY_RELEASE=$SENTRY_RELEASE
COPY --from=production-dependencies /workspace/node_modules ./node_modules
COPY --from=production-dependencies /workspace/packages/contracts ./packages/contracts
COPY --from=production-dependencies /workspace/packages/observability ./packages/observability
COPY --from=production-dependencies /workspace/apps/api ./apps/api
USER node
EXPOSE 3001
HEALTHCHECK --interval=20s --timeout=5s --start-period=10s CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.APP_PORT||3001)+'/api/v1/health/live').then(r=>{if(!r.ok)process.exitCode=1}).catch(()=>{process.exitCode=1})"]
CMD ["node", "--import", "./apps/api/dist/instrument.js", "apps/api/dist/main.js"]
