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

The Clerk sign-in component lives at `/sign-in`. Next.js redirects signed-out visitors there and sends the session token to NestJS from the server when the user opens Profile. NestJS checks the Clerk session, issuer and originating web app before looking up or provisioning the internal user. [Clerk request verification](https://clerk.com/docs/reference/backend/authenticate-request)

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

Clerk SDK telemetry is optional. To disable it in the web app, set `NEXT_PUBLIC_CLERK_TELEMETRY_DISABLED=1` in `apps/web/.env.local` and restart Next.js. [Clerk telemetry](https://clerk.com/docs/telemetry)

## Phase 2 Studio verification

Apply migrations with `pnpm --filter @questera/api exec prisma migrate deploy`. The Studio migration seeds Bengaluru with the `Asia/Kolkata` time zone. Studio uses the same Clerk, PostgreSQL and API settings as Profile.

1. Sign in and open `/studio`. Start an experience and save an incomplete draft. Return to Your experiences, reload Studio and reopen the draft from its card.
2. Try to publish from Preview before filling the required fields. Confirm the wizard displays validation errors.
3. Fill Basics, Location, Story and Play details. Add a story card and a multiple-choice challenge with two choices and a private correct choice. Reorder the challenges and confirm Preview displays the new order and player-facing choices.
4. Publish version 1. Edit and save the draft, then inspect PostgreSQL to verify the publication snapshot retained its original title and challenge order. Publish again to create version 2.
5. Open the same draft in two tabs. Save in the first tab and confirm that saving in the second tab returns a revision conflict. Use a second signed-in account to confirm the first account’s drafts stay private.
6. At a mobile viewport width of 375 px, confirm the experience library and editor fit without horizontal scrolling. Verify that Next sends keyboard focus to the new step heading. Request `GET /api/v1/studio` and `POST /api/v1/studio` without a session and expect HTTP 401 for both. Run lint, typecheck and build from the repository root.

```bash
docker compose exec -T db psql -U questera -d questera <<'SQL'
SELECT e.id, e.revision, e.draft->>'title' AS draft_title,
       v.number, v.snapshot->>'title' AS published_title
FROM "Experience" e JOIN "ExperienceVersion" v ON v."experienceId" = e.id
ORDER BY e.id, v.number;
SQL
```

Phase 2 verification used Chrome DevTools MCP with an existing Clerk session. Chrome confirmed draft save and reload, incomplete publication validation, challenge reordering, the player preview and publication of versions 1 and 2, including publication at 375 px. A clean browser context redirected to sign-in. PostgreSQL preserved the version 1 snapshot after the draft title changed. A loopback API fixture with two local identities verified owner isolation and concurrent publication conflicts, and signed-out API requests returned HTTP 401.

Lint, typecheck, and the NestJS build passed. The web production build passed with `pnpm --filter @questera/web exec next build --webpack`. Turbopack’s CSS worker could not bind a local port in the verification environment. A fresh Google OAuth exchange was outside this walkthrough.

### Site-wide visual verification

With the web app and API running, use a signed-in browser to visit Explore, My Hunts, Studio and Leaderboard. Open the avatar menu and select Manage account. Check that the current link is highlighted, Explore links to Studio, and Manage account opens the Account page with personal details, sign-in information, active devices and the capabilities returned by the API. Open Edit name and cancel to verify the form without changing the signed-in identity. At 320 px and 375 px, confirm the bottom navigation and page content fit without horizontal scrolling. At 768 px, confirm the navigation moves into the header and all four navigation destinations and the account menu remain visible. Use a clean browser context to open `/studio` and check the sign-in redirect and form. Visit `/status` for the development health panel and an unknown URL for the recovery link.
