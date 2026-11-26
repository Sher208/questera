# WSL setup

Use Ubuntu on WSL 2, Git, Node.js 24 LTS (24.11 or later), pnpm 12.23.0, VS Code WSL integration, and a reachable Docker daemon with Compose v2. Keep the checkout on the Linux filesystem.

From the repository root:

```bash
cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.local.example apps/web/.env.local
pnpm install --frozen-lockfile
docker compose up -d --wait db
pnpm dev
```

The examples use local-only credentials. Keep the Compose password and API connection string in sync. If 5432 is in use, set `POSTGRES_PORT=5433` in the root `.env` and change the port in `apps/api/.env` to match. The web app uses the server-only `API_BASE_URL`.

## Verify

```bash
docker compose ps
docker compose exec -T db pg_isready -U questera -d questera
curl -i http://localhost:3001/api/v1/health
curl -fsS http://localhost:3000/
```

Visit http://localhost:3000 for the connected state. Run `docker compose stop db` and refresh to see the database unavailable state and HTTP 503 from the API. Run `docker compose up -d --wait db` to check recovery. To check the API unreachable state, stop both watchers, start only the web app with `pnpm --filter @questera/web dev`, and refresh.

Stop application watchers with Ctrl+C. Shut down PostgreSQL with `docker compose down` to retain the named volume. Then run the checks from the root:

```bash
pnpm lint
pnpm typecheck
pnpm build
```

The workspace generates the Prisma client as needed. When a future milestone introduces schema changes, use `pnpm --filter @questera/api db:migrate --name <migration-name>` with PostgreSQL running and commit the migration alongside the schema.

## Phase 0 verification environment

This checkout was verified on Ubuntu 20.04.6 under WSL 2 with Node 24.20.0, pnpm 12.23.0, and Compose 2.13.0. Port 5432 was already occupied, so the checks used 5433. The Compose project is named `questera-foundation` to isolate its container, network, and volume from older local Questera stacks.

The locked install, lint, typecheck, and build passed. The health endpoint returned 200 with PostgreSQL running, 503 while it was stopped, and 200 after restart without restarting the API. HTTP checks confirmed the corresponding server-rendered page states.
