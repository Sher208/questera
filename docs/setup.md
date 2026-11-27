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

With the web app and API running, use a signed-in browser to visit Explore, My Hunts, Studio and Live. Open the avatar menu and select Manage account. Check that the current link is highlighted, the Studio link opens the experience library, and Manage account opens the Account page with personal details, sign-in information, active devices and the capabilities returned by the API. Open Edit name and cancel to verify the form without changing the signed-in identity. At 320 px and 375 px, confirm the bottom navigation and page content fit without horizontal scrolling. At 768 px, confirm the navigation moves into the header and all four navigation destinations and the account menu remain visible. Use a clean browser context to open `/studio` and check the sign-in redirect and form. Visit `/status` for the development health panel and an unknown URL for the recovery link.

### Challenge engine playtest API

Apply migrations with `pnpm --filter @questera/api exec prisma migrate deploy` and start the apps with `pnpm dev`. In Studio, publish an experience with a story card, an automatic text challenge, and a manual text challenge in that order. Use the signed-in owner's Clerk session token as a bearer token for these requests against `http://127.0.0.1:3001/api/v1`.

1. Send `POST /challenge-runs` with `{"experienceId":"<experience UUID>"}`. Repeat the request and confirm it returns the same run ID for the published version.
2. Send `GET /challenge-runs/<runId>`. Confirm it returns the story card and omits future challenges, accepted answers, and private criteria.
3. Send `POST /challenge-runs/<runId>/attempts` with `{"id":"<new UUID>","challengeId":"<story UUID>"}`. Repeat the same request and confirm progress advances once. Use a fresh attempt ID for each new answer.
4. Submit a wrong answer and then a correct answer for the text challenge by adding an `answer` string to the attempt body. Confirm the wrong answer leaves the current challenge active.
5. Submit the manual challenge and confirm progress stays at that challenge until a review is recorded. Send `POST /challenge-runs/<runId>/attempts/<attemptId>/review` with `{"approved":true}`. Repeat it and confirm the run stays complete.
6. Use a second account to check that the original run and experience cannot be accessed through the playtest API. Use the photo workflow below for photo attempts. The JSON answer endpoint rejects photo challenges.

Run `pnpm lint`, `pnpm typecheck` and `pnpm build` for workspace checks.

### Scheduled sessions API

Apply migrations with `pnpm --filter @questera/api exec prisma migrate deploy`. With the API running, use Clerk bearer tokens and the `http://127.0.0.1:3001/api/v1` base URL.

1. Publish an experience in Studio. As its owner, send `POST /sessions` with `experienceId`, `visibility` (`PUBLIC` or `PRIVATE`), offset-aware `startsAt` and `endsAt`, a positive integer `capacity`, and boolean `allowLateEntry`. Try the same request with a non-owner account and expect 404.
2. Create one public and one private session. Check `GET /sessions` returns only the public session, with its available seat count and no private challenge data. Pass `?after=<nextCursor>` when a cursor is returned.
3. For a private session, save the returned invitation code and share it with intended participants. Send `POST /sessions/<id>/registrations` with `{"inviteCode":"<code>"}`. A missing or incorrect code should return 404. Use `{}` for public registration.
4. For a one-seat session, send simultaneous registration requests from two accounts. Expect one success and one 409. Repeat the successful request and confirm it returns the original registration. Verify that new registration closes at kickoff unless late entry is enabled, and closes at the ending time in either case.
5. Republish the experience and verify that the existing session still uses the original published snapshot.

Run `pnpm lint`, `pnpm typecheck`, and `pnpm build` after changes.

### Explore, My Hunts and Play walkthrough

1. Apply migrations and start the apps. Schedule a public solo session using the API above and use a published experience with a story card and an automatic text challenge.
2. In Explore, register as a separate signed-in player. Confirm the hunt appears in My Hunts and cannot be started before kickoff. For a private session, select Join private hunt at the top of Explore and enter the session ID and invitation code.
3. At kickoff, reload My Hunts and select Start hunt. Acknowledge the story, submit a wrong answer, then submit the correct answer. Confirm the completion count, reload the page and open the result again from My Hunts.
4. Register in a second session for the same published version. Confirm that session starts at its first challenge. Try opening either run as an unrelated account and expect a 404.
5. After closing, confirm saved results remain readable and new attempts return 409. For a manual challenge, submit before closing and use the host account to review via the challenge-run endpoint. Confirm the player can refresh to see the decision and that a non-host cannot review.

### Phase 5 private photo storage

1. In Amazon S3, create a dedicated bucket in the chosen AWS region. Enable Block Public Access and Bucket owner enforced object ownership. Use default SSE-S3 encryption and keep versioning disabled for this bucket.
2. Give the API's AWS role or local AWS profile only `s3:PutObject` and `s3:GetObject` on `arn:aws:s3:::YOUR_BUCKET/evidence/*`. Use the SDK's default credential chain. A local profile can be selected with `AWS_PROFILE`. In deployment, use the workload role. Browser requests use the same-origin web application, so the bucket needs no CORS rule.
3. Add `AWS_REGION` and `PHOTO_BUCKET` to `apps/api/.env`, then restart the API. Apply the migrations with `pnpm --filter @questera/api exec prisma migrate deploy`. The API returns 503 for photo uploads when storage is unconfigured.
4. Set an S3 lifecycle rule to expire objects under `evidence/` 30 days after upload. This includes evidence, replaced references and unlinked objects left after a failed database commit. Schedule field sessions and review within that window, and refresh reference photos for later play. A bucket operator can delete an object sooner using privileged AWS access. The application retains attempt outcomes, review feedback and the media metadata after evidence expires. Expired objects return 404 through the authenticated media endpoint.

The API accepts JPEG, PNG and WebP files up to 8 MiB and 40 megapixels. It validates the declared format against the bytes, decodes and re-encodes the image, applies orientation, removes metadata and stores a JPEG capped at 2,048 pixels on either side. Evidence access uses the authenticated API, with no public URLs. [AWS SDK S3 examples](https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/javascript_s3_code_examples.html)

### Phase 5 walkthrough

1. Prepare [The Hidden Secrets of Bengaluru](hidden-secrets-of-bengaluru.md) in Studio and schedule it. Open the hosted session in Live. Upload a reference photo and confirm that another account cannot open its media URL.
2. As a separate registered player on a phone, start at kickoff. Select or take a photo, preview and replace it, submit it, and check the upload progress and waiting state. A corrupt file or mismatched format should fail before creating an attempt.
3. Check the pending submission in Live and open the evidence. Reject with feedback. Confirm the player remains on the same challenge and sees the feedback. Submit another photo and approve it. Confirm the player advances once. A non-host should receive 404 when opening the dashboard, evidence or review endpoint.
4. Disconnect and reconnect the player's browser around a decision. The active challenge should reflect the latest saved state after reconnecting. Complete the last photo challenge and confirm it advances without a manual decision.
5. Run `pnpm lint`, `pnpm typecheck`, `pnpm build`, and `pnpm --filter @questera/api exec prisma migrate status`.

A real S3 upload and a two-account, on-site mobile walkthrough are required to verify this milestone end to end.

Phase 5 local verification applied all six migrations to PostgreSQL. A loopback Nest walkthrough with temporary users and an in-memory replacement for S3 verified public discovery, capacity, kickoff, raw JPEG upload, malformed and oversized images, private reference and evidence access, idempotent upload and review, rejection feedback, SSE updates and completion. Chrome confirmed the signed-out Explore redirect. Lint, typecheck and the API build passed. The web build passed with `pnpm --filter @questera/web exec next build --webpack`; the standard Turbopack build could not bind a CSS worker port in the verification environment. The local API has no `AWS_REGION` or `PHOTO_BUCKET` configured.

The signed-in Chrome walkthrough used a private one-seat event, **Cubbon Park — Chrome walkthrough**. Publish a Studio experience with a story card, an automatic text answer, and a manual text review, then schedule it as private with the session API. The Chrome run confirmed rejection of an incorrect invitation code, registration with the valid code, story progression, incorrect and correct answers, and Live rejection feedback followed by resubmission and approval. The player and Live tabs updated without manual reloads, and My Hunts showed the saved result at a 375 px mobile viewport without horizontal overflow. One Clerk account acted as host and player in separate tabs. Real photo upload and cross-account access remain outside this browser walkthrough.

To check shared page styling, open Live, a hosted session, Explore, My Hunts and a saved Play result using the signed-in Chrome walkthrough account. Confirm that the headings and bordered panels match across these pages. In the hosted session, check the review count, player progress and activity on desktop and at 375 px. The review queue should appear first in the single-column mobile layout. Main navigation has four destinations. Competitive standings are planned for Live and hunt results in Phase 7.

The Play redesign was checked in signed-in Chrome at 375 px. From My Hunts, open an active hunt, advance a story card and submit a wrong written answer. Confirm that the challenge type and completed count appear as badges, the progress indicator advances only after successful submissions, and the retry message appears beside the current challenge. Open a completed run from My Hunts and verify the total and return link. The Chrome walkthrough checked story, written answer and completion layouts without horizontal overflow. Real photo evidence remains covered by the separate storage walkthrough.

The dedicated private hunt entry was checked in signed-in Chrome at 375 px. Open Explore and select the header’s Join private hunt button. An incorrect code should show an error on the invitation page. A valid code should redirect to My Hunts with the session listed.

For the Studio mobile step navigation, open a new experience in Chrome at 320 px or 390 px. Confirm the six labels stay on one horizontally scrollable row. Use Next to reach Preview, then select Basics and confirm the active button scrolls back into view. The page itself should have no horizontal overflow.
