# Local development

See [PWA setup and verification](pwa.md) for home-screen installation, offline navigation and production-build checks. The development server does not register a service worker.

Use Node 24.11+, pnpm 12.23.0 and Docker Compose v2. Copy the examples as described below. The default database password and SeaweedFS credentials are for loopback development only. Use a URL-safe database password with the local container app profile.

```sh
cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.local.example apps/web/.env.local
pnpm install --frozen-lockfile
docker compose up -d --build --wait db
pnpm --filter @questera/api exec prisma migrate deploy
pnpm dev
```

Open `http://localhost:3000/status`, and check `http://127.0.0.1:3001/api/v1/health/live` and `/api/v1/health/ready`. To enable login, copy your Clerk development instance keys and issuer into the app files and set `AUTH_PROVIDER=clerk`. See [setup](setup.md) for detailed gameplay walkthroughs. For host-run API storage, start `docker compose --profile storage up -d storage` and set the API S3 variables to the loopback SeaweedFS endpoint and the root Compose credentials.

To use containerized apps, set `LOCAL_API_ENV_FILE=./apps/api/.env` and `LOCAL_WEB_ENV_FILE=./apps/web/.env.local` in root `.env`. Copy the web publishable key to root `.env` for the web image build. Then run `docker compose --profile app --profile web up -d --build`. The `app` profile starts the API, waits for the one-shot migration, and brings up SeaweedFS. The `web` profile is optional and uses the Compose API hostname. Both services bind host ports to loopback. A PostgreSQL 17 volume created by the previous Compose file uses the same data directory and volume name. Back it up before changing the image.

## Browse PostgreSQL with Prisma Studio

With your local PostgreSQL running, run `pnpm db:studio` from the repository root. Open `http://localhost:5555` and select a table. Studio reads `DATABASE_URL` from `apps/api/.env` through the existing Prisma configuration. Use your local database URL because Studio can edit rows. Press **Ctrl+C** to stop it.

## Local storage and checks

Start SeaweedFS and set `STORAGE_PROVIDER=s3` in `apps/api/.env`. Use `S3_ENDPOINT=http://127.0.0.1:9000`, `S3_REGION=us-east-1`, `S3_BUCKET=questera`, and `S3_FORCE_PATH_STYLE=true`. Match the endpoint port and credentials to the Compose settings in root `.env`. The example uses `questera-local` and `questera-dev-only` for the key pair. Restart the API after changing its environment.

Run the storage integration check to create the private bucket if needed and verify access. It removes its test object.

```sh
docker compose --profile storage up -d storage
pnpm prepare:workspace
pnpm --filter @questera/api build
node --env-file=apps/api/.env --test apps/api/test/storage.integration.mjs
```

### Browse local objects

With the storage profile running, open `http://localhost:12535` and sign in as `admin` with the local `LOCAL_S3_SECRET_KEY` from root `.env` (`questera-dev-only` with the examples). In **File Browser**, open `buckets` and then `questera`. Photos appear under `evidence/` after the first upload. The dashboard shares the local SeaweedFS container and binds to loopback. Set `LOCAL_S3_ADMIN_PORT` if you need a different browser port. The application uses the S3 API on port `9000`.

Run `pnpm lint`, `pnpm typecheck`, `pnpm build`, and `node --test apps/api/test/infrastructure.test.mjs`. Run `node --test apps/api/test/identity.integration.mjs` with `QUESTERA_INFRA_TEST_DATABASE_URL` pointing to a disposable migrated database. This checks concurrent identity mapping, revocation and private photo ownership. Confirm the database extension via `docker compose exec db psql -U questera -c 'SELECT PostGIS_Version()'`. For an authenticated smoke test, sign in as a host and a separate player. Publish a photo challenge, submit a valid image as the player, review it as host, and open image URLs from an unrelated account and signed-out browser. Check that unauthorized accounts receive an error, and verify malformed images and repeated attempt IDs using the setup walkthrough.

## Responsive web smoke check

### Watch an agent's remote browser over SSH

When the agent starts a dedicated test browser with its debugging port bound to `127.0.0.1:9222` on the development server, run this in a terminal on your own computer, using your normal SSH destination:

```sh
ssh -N -L 9222:127.0.0.1:9222 your-user@your-server
```

Keep the tunnel open. In local Chrome, open `chrome://inspect/#devices`, enable **Discover network targets**, select **Configure**, and add `localhost:9222`. Select **inspect** beside a Questera tab, then enable **Toggle screencast** in DevTools to see the page live. Separate test-account contexts appear as separate Questera targets. A normal visit to port 9222 can look blank; `http://localhost:9222/json/version` should return debugger information when the tunnel works. The debugging connection uses the dedicated test profile and stays on loopback.

To open the app independently in your own browser, forward port 3000 with `ssh -N -L 3000:127.0.0.1:3000 your-user@your-server` and visit `http://localhost:3000`. That creates a separate browser session from the agent's.

### Checklist

Use Chrome's responsive mode at 320, 390, and 1440 CSS pixels. Sign in with a development account that has a public hunt registration and a published experience.

1. Open Explore and confirm **Public hunts** and its search and format filters follow the page heading. Check that **Join with a hunt key** fits in the header at desktop and phone widths. Open it, submit a malformed key, and confirm the input is marked invalid with feedback. Return to Explore and check the hunt cards for meeting point, date, seats, and registration status. Use **View in My Hunts** on a registered hunt and confirm it links to the matching card.
2. In My Hunts, expand the two team options on an eligible team hunt and check that only one stays open. When a test hunt is active, open Play and confirm the current challenge and its action fit above the mobile navigation when scrolled into view.
3. In Studio, open a published experience with its pencil icon. Check that all six editor steps are visible at phone width, that selecting a step focuses its heading, and that **Preview** shows the player view. Return to the library and open **Schedule hunt** to check the date inputs and selects. For experiences with a session open for registration, use the share icon to open the session sharing page.
4. Switch to Gamemaster from the avatar menu. Verify Overview, Studio and Sessions are available, then switch to Player and check for Explore and My Hunts. Open a direct Studio or session link and confirm it shows Gamemaster navigation. At phone widths, confirm the bottom bar shows the current workspace’s labels. On desktop, use the chevron at the right of the sidebar above the account row to collapse it. Reload and verify the centered chevron above the avatar expands the sidebar again.
5. Open an upcoming session and verify Setup shows the published meeting point, seat count, dates and sharing controls. Schedule a disposable fastest-finish hunt with a manual text challenge. Register as a player, start after kickoff, and submit an answer. In the Gamemaster session, reject it with feedback. Resubmit as the player, approve it, and check the automatic refresh, Roster and Activity. After the review deadline, reopen the session and verify Results shows final standings.

Run `pnpm lint`, `pnpm typecheck`, and `pnpm build`. In a development environment that prevents Turbopack from binding its build worker to a local port, verify the builds with `pnpm --filter @questera/api build` and `pnpm --filter @questera/web build --webpack` after workspace preparation.

## Phase 8 progression smoke check

Follow [advanced progression verification](setup.md#phase-8-advanced-progression) for sequential optional cards, open exploration, ALL/ANY/N-of-M dependencies, shared route choices, nested branch exclusion, automatic composite evidence and closing-time review. Use a disposable migrated PostgreSQL/PostGIS database for races and direct HTTP checks; do not bypass authentication in the application. A temporary fixture API may substitute local identities and image storage for isolated checks, but that does not verify Clerk or the real storage provider.

Verify both the default card and a selected `?challengeId=<UUID>` in Play. The corresponding SSE query must track that selection. Completed counts are verified challenge counts; completion itself comes from `completedAt`, so a branched run can finish with fewer verified cards than the authored total. No automated test suite is added during this milestone.

The 30 November 2026 completion pass used the actual standalone production web output and a signed-in Clerk development account for Studio and Play, plus 104 isolated HTTP/database checks. Existing infrastructure and identity/private-photo checks passed; the latter's fixture now supplies the submission author required by the schema. See the setup walkthrough for the verified routes, provider substitutions and remaining field/storage checks.

For the refreshed Player and Gamemaster interface, follow [UI verification](ui-verification.md). Shared terminology, component ownership and theme customization are documented in the [design system](design-system.md). No additional environment configuration is required.
