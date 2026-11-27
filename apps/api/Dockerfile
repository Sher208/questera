FROM node:24-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /workspace

FROM base AS dependencies
RUN npm install --global pnpm@12.23.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/contracts/package.json packages/contracts/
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
RUN pnpm prepare:workspace && pnpm --filter @questera/api build

FROM base AS production-dependencies
RUN npm install --global pnpm@12.23.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/contracts/package.json packages/contracts/
COPY --from=build /workspace/packages/contracts/dist packages/contracts/dist
COPY packages/contracts/tsconfig.json packages/contracts/
COPY --from=build /workspace/apps/api/dist apps/api/dist
RUN pnpm install --prod --frozen-lockfile --filter @questera/api...

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=production-dependencies /workspace/node_modules ./node_modules
COPY --from=production-dependencies /workspace/packages/contracts ./packages/contracts
COPY --from=production-dependencies /workspace/apps/api ./apps/api
USER node
EXPOSE 3001
HEALTHCHECK --interval=20s --timeout=5s --start-period=10s CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.APP_PORT||3001)+'/api/v1/health/live').then(r=>{if(!r.ok)process.exitCode=1}).catch(()=>{process.exitCode=1})"]
CMD ["node", "apps/api/dist/main.js"]
