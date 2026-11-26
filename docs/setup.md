# WSL setup

Use Ubuntu on WSL 2, Git, Node.js 24 LTS (24.11 or later), pnpm 12.23.0, VS Code WSL integration, and a reachable Docker daemon with Compose v2. Keep the checkout on the Linux filesystem.

From the repository root:

```bash
cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.local.example apps/web/.env.local
pnpm install --frozen-lockfile
docker compose up -d --wait db
pnpm --filter @questera/api exec prisma migrate deploy
pnpm dev
```

The examples use local-only credentials. Keep the Compose password and API connection string in sync. If 5432 is in use, set `POSTGRES_PORT=5433` in the root `.env` and change the port in `apps/api/.env` to match. The web app uses the server-only `API_BASE_URL`.

## Verify

```bash
docker compose ps
docker compose exec -T db pg_isready -U questera -d questera
curl -i http://localhost:3001/api/v1/health
curl -fsS http://localhost:3000/status
```

Visit http://localhost:3000/status for the connected state. Run `docker compose stop db` and refresh to see the database unavailable state and HTTP 503 from the API. Run `docker compose up -d --wait db` to check recovery. To check the API unreachable state, stop both watchers, start only the web app with `pnpm --filter @questera/web dev`, and refresh.

Stop application watchers with Ctrl+C. Shut down PostgreSQL with `docker compose down` to retain the named volume. Then run the checks from the root:

```bash
pnpm lint
pnpm typecheck
pnpm build
```

The workspace generates the Prisma client as needed. When developing schema changes, use `pnpm --filter @questera/api db:migrate --name <migration-name>` with PostgreSQL running and commit the migration alongside the schema.

## Phase 0 verification environment

This checkout was verified on Ubuntu 20.04.6 under WSL 2 with Node 24.20.0, pnpm 12.23.0, and Compose 2.13.0. Port 5432 was already occupied, so the checks used 5433. The Compose project is named `questera-foundation` to isolate its container, network, and volume from older local Questera stacks.

The locked install, lint, typecheck, and build passed. The health endpoint returned 200 with PostgreSQL running, 503 while it was stopped, and 200 after restart without restarting the API. HTTP checks confirmed the corresponding server-rendered page states.

## Phase 1 Clerk and Google sign-in

1. Create a development application in the [Clerk Dashboard](https://dashboard.clerk.com/).
2. Under **SSO connections**, enable **Google** for sign-up and sign-in. A development instance can use Clerk’s shared Google OAuth credentials and redirect URI. Review active sign-in methods if the deployment should offer Google exclusively. [Clerk Google setup](https://clerk.com/docs/guides/configure/auth-strategies/social-connections/google)
3. From **API keys**, add the same instance’s publishable key and secret key to both app environment files. In `apps/web/.env.local` use `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`. In `apps/api/.env` use `CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`.
4. In `apps/api/.env`, set `CLERK_ISSUER` to the instance’s Clerk Frontend API origin, including `https://` and omitting the trailing slash. Set `CLERK_AUTHORIZED_PARTIES=http://localhost:3000`. For multiple web origins, use comma-separated exact origins. Use the same hostname in your browser.
5. Apply the migration using `pnpm --filter @questera/api exec prisma migrate deploy` and restart both app processes after changing their environment files. Keep the secret key and local environment files out of source control.

The hosted sign-in component lives at `/sign-in`. Next.js redirects signed-out visitors there and sends the session token to NestJS from the server when the user opens Profile. NestJS checks the Clerk session, issuer and originating web app before looking up or provisioning the internal user. [Clerk request verification](https://clerk.com/docs/reference/backend/authenticate-request)

For production, create a Clerk production instance, configure the app domain and Clerk DNS records, and use its matching keys and issuer. Set the authorized parties to the deployed HTTPS web origins. Enable custom Google credentials using a Google OAuth web client and register the exact redirect URI shown in Clerk. Set the production publishable key before building Next.js. [Clerk Google production setup](https://clerk.com/docs/guides/configure/auth-strategies/social-connections/google)

### Phase 1 verification

With the database and apps running:

```bash
curl -i http://localhost:3000/studio
curl -i http://localhost:3000/profile
curl -i http://localhost:3001/api/v1/me
curl -i -H 'Authorization: invalid' http://localhost:3001/api/v1/me
pnpm --filter @questera/api exec prisma migrate status
```

Expect redirects to sign-in for the web routes, HTTP 401 for both API calls, and an up-to-date migration status. With Clerk configured, also check that `Authorization: Bearer invalid` returns HTTP 401.

In a private browser window, open `/profile` and sign in with Google. Confirm Profile displays Player and Gamemaster, revisit it, and check that the same Clerk subject has one database row. Use desktop and a 375 px mobile viewport to check the navigation placement, active item, keyboard focus and sign-out. After signing out, a direct link to Studio should redirect again.

```bash
docker compose exec -T db psql -U questera -d questera -c 'SELECT id, role FROM "User";'
```

The SDKs are pinned to Clerk Next.js 7.10.10 and Clerk Backend 3.33.1. Their peer and engine ranges cover this workspace’s Next.js 16, React 19 and Node 24 versions. pnpm recorded version-specific release-age exceptions for the Clerk packages resolved during the install.

The frozen install, lint, typecheck and build passed. The built apps redirected signed-out requests for Explore, Studio, Profile, Play, Live and an invitation path. The public status page reported a healthy API and database. NestJS returned 401 for missing or malformed authorization headers. PostgreSQL reported the migration as current and assigned `MEMBER` to an insert that was rolled back. Live Google sign-in, successful Clerk token verification and the authenticated desktop and mobile walkthrough remain pending until a Clerk instance is configured.
