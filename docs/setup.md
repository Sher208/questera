# WSL setup

For phone testing over Tailscale, PR previews and production on a Raspberry Pi, follow the [Pi deployment runbook](pi-deployment-runbook.md).

For Phase 9’s installable app and public reconnect page, see [PWA setup and verification](pwa.md). Use a production build to verify service worker behavior.

Use Ubuntu on WSL 2, Git, Node.js 24 LTS (24.11 or later), pnpm 12.23.0, VS Code WSL integration, and a reachable Docker daemon with Compose v2. Keep the checkout on the Linux filesystem.

From the repository root:

```bash
cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.local.example apps/web/.env.local
pnpm install --frozen-lockfile
docker compose up -d --build --wait db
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

Visit http://localhost:3000/status for the connected state. Run `docker compose stop db` and refresh to see the database unavailable state and HTTP 503 from the API. Run `docker compose up -d --build --wait db` to check recovery. To check the API unreachable state, stop both watchers, start only the web app with `pnpm --filter @questera/web dev`, and refresh.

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
4. In `apps/api/.env`, set `AUTH_PROVIDER=clerk` and `AUTH_ISSUER` to the instance’s Clerk Frontend API origin, including `https://` and omitting the trailing slash. Set `CLERK_AUTHORIZED_PARTIES=http://localhost:3000,http://127.0.0.1:3000` to allow both local URLs. For other ports or hosts, list the exact origins you use in your browser. Restart the API after changing these values.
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

In a private browser window, open `/profile` and sign in with Google. Confirm Profile displays Player and Gamemaster, revisit it, and check that the same Clerk subject has one database row. On desktop and at 375 px, open the avatar popover, check both workspace links and use **Manage account** to open `/profile`. Open it with the keyboard, tab to the first link and press Escape to confirm focus returns to the avatar. Reopen it and click outside to dismiss it. Copy a direct Studio link, choose **Sign out** in the popover, and confirm `/sign-in` opens. Reopen the Studio link to confirm it redirects to sign-in.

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

With the web app and API running, use a signed-in browser to visit Explore and My Hunts in Player. Switch to Gamemaster and visit Overview, Studio and Sessions. Open the avatar menu and select Manage account. Check that the current link is highlighted, the Studio link opens the experience library, and Manage account opens the Account page with personal details, sign-in information, active devices and the capabilities returned by the API. Open Edit name and cancel to verify the form without changing the signed-in identity. At 320 px and 375 px, confirm the bottom navigation and page content fit without horizontal scrolling. At 768 px, confirm that the workspace switch and the active workspace’s navigation appear in the desktop sidebar. Use a clean browser context to open `/studio` and check the sign-in redirect and form. Visit `/status` for the development health panel and an unknown URL for the recovery link.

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
2. In Explore, register as a separate signed-in player. Confirm the hunt appears in My Hunts and cannot be started before kickoff. For a private session, select **Join with a hunt key** at the top of Explore and paste the host's hunt key.
3. At kickoff, reload My Hunts and select Start hunt. Acknowledge the story, submit a wrong answer, then submit the correct answer. Confirm the completion count, reload the page and open the result again from My Hunts.
4. Register in a second session for the same published version. Confirm that session starts at its first challenge. Try opening either run as an unrelated account and expect a 404.
5. After closing, confirm saved results remain readable and new attempts return 409. For a manual challenge, submit before closing and use the host account to review via the challenge-run endpoint. Confirm the player can refresh to see the decision and that a non-host cannot review.

### Phase 5 private photo storage

1. For production, use a private S3-compatible bucket and scope the object credential to that bucket. PR previews use their own [SeaweedFS volumes](pi-deployment-runbook.md#3-bring-up-preview-slot-1-by-hand). For local development, use the [local Compose storage profile](local-development.md).
2. Set `STORAGE_PROVIDER=s3` and the provider's endpoint, signing region, bucket and credentials using [the S3 settings](infrastructure.md#private-object-storage). Restart the API and run `pnpm --filter @questera/api exec prisma migrate deploy`. The API returns 503 for authorized uploads when storage is disabled.
3. Apply an `evidence/` lifecycle rule for the existing 30-day media retention policy. This covers replaced reference photos and unlinked objects left after database write failures. Review submissions before their media expires and refresh references for future sessions. The application retains attempt outcomes and metadata. Expired objects return 404 through the authenticated media endpoint.

The API accepts JPEG, PNG and WebP files up to 8 MiB and 40 megapixels. It validates the declared format against the bytes, decodes and re-encodes the image, applies orientation, removes metadata and stores a JPEG capped at 2,048 pixels on either side. Evidence access uses the authenticated API, with no public URLs. [AWS SDK S3 examples](https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/javascript_s3_code_examples.html)

### Phase 5 walkthrough

1. Prepare [The Hidden Secrets of Bengaluru](hidden-secrets-of-bengaluru.md) in Studio and schedule it. Open the hosted session in Gamemaster → Sessions. Upload a reference photo in Setup and confirm that another account cannot open its media URL.
2. As a separate registered player on a phone, start at kickoff. Select or take a photo, preview and replace it, submit it, and check the upload progress and waiting state. A corrupt file or mismatched format should fail before creating an attempt.
3. Open Review for the hosted session and open the pending evidence. Reject with feedback. Confirm the player remains on the same challenge and sees the feedback. Submit another photo and approve it. Confirm the player advances once. A non-host should receive 404 when opening the dashboard, evidence or review endpoint.
4. Disconnect and reconnect the player's browser around a decision. The active challenge should reflect the latest saved state after reconnecting. Complete the last photo challenge and confirm it advances without a manual decision.
5. Run `pnpm lint`, `pnpm typecheck`, `pnpm build`, and `pnpm --filter @questera/api exec prisma migrate status`.

A real S3 upload and a two-account, on-site mobile walkthrough are required to verify this milestone end to end.

Phase 5 local verification applied all six migrations to PostgreSQL. A loopback Nest walkthrough with temporary users and an in-memory replacement for S3 verified public discovery, capacity, kickoff, raw JPEG upload, malformed and oversized images, private reference and evidence access, idempotent upload and review, rejection feedback, SSE updates and completion. Chrome confirmed the signed-out Explore redirect. Lint, typecheck and the API build passed. The web build passed with `pnpm --filter @questera/web exec next build --webpack`; the standard Turbopack build could not bind a CSS worker port in the verification environment. This historical check used the storage configuration available at that milestone.

The signed-in Chrome walkthrough used a private one-seat event, **Cubbon Park — Chrome walkthrough**. Publish a Studio experience with a story card, an automatic text answer, and a manual text review, then schedule it as private with the session API. The Chrome run confirmed rejection of an incorrect invitation code, registration with the valid code, story progression, incorrect and correct answers, and Live rejection feedback followed by resubmission and approval. The player and Live tabs updated without manual reloads, and My Hunts showed the saved result at a 375 px mobile viewport without horizontal overflow. One Clerk account acted as host and player in separate tabs. Real photo upload and cross-account access remain outside this browser walkthrough.

Using the signed-in Chrome walkthrough account, check the layout and navigation in Player and Gamemaster on desktop and at 375 px. Open an upcoming session and confirm Setup shows timing and sharing controls. Open an active session and confirm Review is selected by default. Open Roster and Activity to check progress and recent submissions.

The Play redesign was checked in signed-in Chrome at 375 px. From My Hunts, open an active hunt, advance a story card and submit a wrong written answer. Confirm that the challenge type and completed count appear as badges, the progress indicator advances only after successful submissions, and the retry message appears beside the current challenge. Open a completed run from My Hunts and verify the total and return link. The Chrome walkthrough checked story, written answer and completion layouts without horizontal overflow. Real photo evidence remains covered by the separate storage walkthrough.

The dedicated private hunt entry was checked in signed-in Chrome at 375 px. Open Explore and select **Join with a hunt key**. An incorrect key should show an error. A valid key should redirect to My Hunts with the session listed.

For the Studio mobile step navigation, open a new experience in Chrome at 320 px or 390 px. Confirm the six labels stay on one horizontally scrollable row. Use Next to reach Preview, then select Basics and confirm the active button scrolls back into view. The page itself should have no horizontal overflow.

For the current Compose profiles, PostGIS and SeaweedFS, see [local development](local-development.md). For production providers and environment settings, see [infrastructure](infrastructure.md).

## Phase 6 GPS checkpoints

### Google Maps setup

1. In Google Cloud Console, create a project for Questera Maps, link a billing account and enable **Maps JavaScript API**. [Google Maps JavaScript API setup](https://developers.google.com/maps/documentation/javascript/get-api-key)
2. Under **Billing → Budgets & alerts**, create a project-scoped budget and configure thresholds and email recipients. Review the Maps JavaScript API quotas separately if you need to limit request volume. [Cloud Billing budgets](https://docs.cloud.google.com/billing/docs/how-to/budgets)
3. Under **APIs & Services → Credentials**, create a browser API key. Select **Websites** under application restrictions and **Maps JavaScript API** under API restrictions. For local development, authorize `http://localhost:3000/*`, or `http://127.0.0.1:3000/*` if you open that address. Use separate preview and production keys restricted to their exact HTTPS web hosts. Enable the Android Maps SDK when the native app needs it. [Maps API key restrictions](https://developers.google.com/maps/api-security-best-practices)
4. Set `GOOGLE_MAPS_BROWSER_KEY` in `apps/web/.env.local` for local development, or in the Next.js runtime environment for a PR preview or production. Restart the local web service or roll out the web environment change. In Studio, add a GPS checkpoint and select **Open Google Maps** to load the map. You can also enter coordinates or use the browser location.
5. For Map Adventure, create a **JavaScript** map ID under **Google Maps Platform → Map Management** and set `GOOGLE_MAPS_MAP_ID` in the same web runtime environment. `DEMO_MAP_ID` can be used for local smoke checks. Restart the web app after changing either variable. With both values configured, Studio Route and Play load interactive pins. With either value absent, Route uses coordinate entry and Play uses the revealed stop list. [Google Maps Advanced Markers setup](https://developers.google.com/maps/documentation/javascript/advanced-markers/start)

### Local and preview walkthrough

1. Run `pnpm --filter @questera/api exec prisma migrate deploy` against your development database. Start the API and web app and sign in as the Gamemaster. Use localhost for desktop geolocation. For a phone, open the HTTPS PR preview in Chrome and use its Clerk accounts. A phone loading a plain HTTP LAN address lacks a secure context. [Web geolocation specification](https://www.w3.org/TR/geolocation/)
2. In Studio, create a story card, a GPS checkpoint, and a text answer challenge. Add a clue to the GPS challenge. In Google Maps, tap a location and check the private coordinates and radius overlay. Try **Use my location** and check that it updates the fields. Enter a discovery radius and maximum reported error, each between 1 and 1,000 meters. For a desktop smoke check, try 40 m and 20 m respectively. These values are for the walkthrough.
3. Save and reload the draft, then open Preview and verify that it shows the clue and describes the location check without exposing the coordinates or thresholds in the preview. Clear a GPS field and verify publication is rejected. Restore the field, publish, and schedule a session using the [scheduled sessions API](#scheduled-sessions-api). Register with a separate player account and start from My Hunts at kickoff.
4. In Play, advance the story card. Use Chrome DevTools to emulate a point outside the radius and select **Check my location**. The player should see retry feedback and remain on the checkpoint. Wait at least five seconds, emulate a point inside the radius, and try again. Complete the text challenge and revisit the saved result in My Hunts. Try denying location permission on a separate run and confirm that Play explains how to allow it again.
5. For direct API checks, send `POST /challenge-runs/<runId>/location` as the player. Use a UUID for each `id` and send `challengeId` with `location` containing numeric `latitude`, `longitude`, `accuracyMeters` and epoch-millisecond `capturedAt`. Check malformed coordinates (400), unrelated accounts (404), inactive challenges and closed sessions (409), and two different attempt IDs within five seconds (429). Check stale and future readings, low accuracy, points inside and outside the radius, and repeat the successful attempt ID to confirm one advancement. Inspect `ChallengeAttempt` in PostgreSQL to confirm the outcome and timestamp were saved and the reading was discarded. The player’s run response should contain the clue and challenge type.
6. Run `pnpm lint`, `pnpm typecheck`, and `pnpm build`.

Local verification applied all nine migrations to an isolated PostgreSQL/PostGIS database. A Nest HTTP walkthrough with local fixture identities checked draft and publication validation, checkpoint privacy, the pinned session version, authorization, session timing, location freshness, accuracy, radius, rate limiting, concurrent retries and mixed-challenge completion. Chrome confirmed that Studio redirected to sign-in and the public status page reported a connected API and database. Lint, typecheck and the API build passed. The web production build passed with `pnpm --filter @questera/web exec next build --webpack` because Turbopack could not bind its CSS worker port in the verification environment.

### Pixel 8 field verification

Publish a hunt in a PR preview with checkpoints at accessible locations in Bengaluru, including an open area and a spot with tall buildings or tree cover. On a Pixel 8, open the HTTPS preview in Chrome, enable precise location, and follow the player flow. At each stop, take repeated readings at the target and at known points near and beyond the chosen radius. Allow at least five seconds between checks. During the experiment, inspect the browser reading and record its reported accuracy, time to obtain a fix, and the verification result. Run a second session with adjusted thresholds to see whether they reduce incorrect rejections at the target and incorrect approvals outside the area. Use those observations to select production thresholds.

## Phase 7 teams and competition

Apply the team competition and team request migrations (`20261128000000_team_competition` and `20261128010000_team_requests`) with `pnpm --filter @questera/api exec prisma migrate deploy` and restart both apps. Existing sessions default to solo play, completion only and a 60-minute review period. Team requests use the existing Clerk and PostgreSQL configuration.

In Studio, publish an experience and select **Schedule hunt** on its card. Enter kickoff and close in IST. The scheduling API also accepts `format` (`SOLO` or `TEAM`), `competition` (`COMPLETION` or `FASTEST_FINISH`) and integer `reviewMinutes` (0 to 1,440).

After scheduling, open the hunt in **Gamemaster → Sessions** and select **Setup**. The **Share session** icon on the experience card also leads to Setup for the selected session. Copy a public hunt key or generate a replacement private key while registration is open. The private scheduling confirmation also shows the initial key. A replacement private key invalidates the old one and preserves existing registrations. Players paste a hunt key in **Explore → Join with a hunt key**. A previously saved session ID and invitation code can be entered together as `<session-id>.<invitation-code>`.

Fastest finish awards one point per approved challenge. Finish time runs from the scheduled kickoff to final verification, including host review time. Finishers sort by time, and incomplete entries sort by points. Exact ties share rank. Only entries that started appear in standings. Play closes at the scheduled end. The host can finish existing reviews during the configured review period. Pending submissions earn no points after the review deadline. Cancelling a session suppresses its standings.

The Phase 7 API uses the same bearer token and `/api/v1` prefix as solo gameplay.

| Endpoint | Request |
| --- | --- |
| `POST /sessions/<id>/invitations` | The host can replace a private session's invitation code while registration is open. |
| `POST /sessions/<id>/teams` | `{ "name": "Trailfinders", "recipientIds": ["<player ID>"] }` from a registered player. The list is optional. |
| `GET /sessions/<id>/teams/players?search=<display name>` | Search between 2 and 80 characters of a display name as a registered player forming a team or a captain with an open roster. |
| `POST /sessions/<id>/teams/requests` | `{ "recipientIds": ["<player ID>"] }` from the captain with an open roster. Send up to 10 requests at once. |
| `GET /sessions/team-requests` | List pending requests for the signed-in recipient. |
| `POST /sessions/<id>/teams/requests/<request-id>` | `{ "decision": "ACCEPT" }` or `{ "decision": "DECLINE" }` from the recipient. |
| `POST /sessions/<id>/teams/invitations` | `{}` from the team captain |
| `POST /sessions/<id>/teams/join` | `{ "inviteCode": "<team code>" }` from a registered player |
| `POST /challenge-runs/sessions/<id>` | `{}` from a registered solo player or team member at kickoff |
| `GET /sessions/<id>/results` | Registered player access to ranked results. The standings field is null before finalization. |
| `GET /moderation/sessions` | Administrator access to session metadata and moderation history |
| `POST /moderation/sessions/<id>` | `{ "action": "UNLIST", "reason": "<reason>" }` or the same request with `CANCEL` |

### Walkthrough

1. Publish a hunt with a story card and a manual review challenge. From Studio, schedule it as a public team hunt with fastest finish, enough seats for four test accounts, a short review period and late entry enabled. Before kickoff, verify Explore shows the format, rules and available seats.
2. Register each player in Explore. In My Hunts, one player opens **Start a team**, enters a name, and selects **Create team**. They create and copy a team code. A second player opens **Join a friend’s team** on the same hunt and pastes that code. Verify the team appears in the host's Roster view. Generate a replacement code and verify a registered player cannot use the old one.
3. At kickoff, verify the original team roster locks. Create a second team during play and verify that a registered teammate can join until a member starts the run. Starting simultaneously from two teammates should return the same run. Verify an unrelated player cannot open the run or see the team's evidence.
4. Submit from one teammate and verify the other teammate's Play view updates. Send a manual submission from the other teammate. Check Review shows the team and the submitting player. Confirm teammate and non-host review attempts return 404. Approve as the host after play closes and before the review deadline. Verify the team result updates and the completion timestamp includes the review time.
5. Leave a second submission pending past the review deadline. Confirm it disappears from the actionable queue, an attempted review returns 409 and the entry receives no point for that challenge. Verify Results shows final standings. Open them in My Hunts as a registered player and verify the player or team row is highlighted. Verify another account without a registration receives 404 from `GET /sessions/<id>/results`. Repeat with a solo completion-only session and confirm normal progress and completion.
6. Use an administrator account configured through the internal `User.role` column. In Sessions, open **Moderate sessions**, unlist a separate open public session with a reason, and verify Explore hides it and the API refuses new registrations. Confirm a previously registered player still has access. Cancel the session with a reason and verify Play and review stop. Confirm the actions and reasons appear in the moderation history. The moderation API returns 403 for ordinary members.
7. Run `pnpm lint`, `pnpm typecheck` and `pnpm build`. In PostgreSQL, inspect `SessionRegistration.teamId`, `ChallengeRun.completedAt`, `ChallengeAttempt.submittedById` and `SessionModeration`. Confirm that one team has a single shared run, each attempt identifies its submitter, and the moderation history records both actions.

To check the card actions, select the pencil icon on a draft and verify it opens the editor. Open **Schedule hunt** from a published card, then use **Share session** on a card with an open session. Open the selected session’s Setup, then generate and copy a new private key. As a player without a registration, verify the old key fails and the new key joins the session through Explore. As an already registered player, confirm My Hunts still shows the session. Check the corresponding public session uses its ID as the key.

Authenticated Chrome verified the edit action, the schedule menu at 375 px, private key generation and copying, and the invalid-key message in Explore. A rolled-back PostgreSQL walkthrough verified host authorization, closed registration, private key replacement, retention of existing registrations, and joins with public and private keys.

Local verification applied all ten migrations to PostgreSQL 17 with PostGIS. Prisma reported zero schema drift, and a separate upgrade preserved an existing solo run and backfilled its attempt submitter. A Nest HTTP walkthrough with fixture identities verified concurrent registration and shared starts, team roster locks, participant authorization, GPS progression, SSE, review timing, standings and moderation. Chrome verified Studio scheduling and moderation on desktop, team and standings flows at 375 px, and Live updates. Lint, typecheck and the API build passed. The production web build passed with `pnpm --filter @questera/web exec next build --webpack` after the default Turbopack build encountered a local CSS worker port restriction. The Phase 7 browser walkthrough used local fixture identities. Live Clerk sign-in and field verification remain pending.

### In-app team request walkthrough

1. Sign in to Questera with at least three test accounts to initialize their profiles. Schedule a public team hunt with a future kickoff and register only the captain. In **My Hunts → Start a team**, enter the team name, search by display name, add the other two players and select **Create team and send requests**. Confirm the captain sees both requests as pending and the hunt still has only the captain's registration.
2. Open **My Hunts** as each recipient. Accept with one account and decline with the other. Confirm the captain sees both decisions, the accepting player has a registration and appears on the roster, and the declining player has no registration. Send an additional invitation from **Invite players** on the team card.
3. Use a private team hunt and confirm a player appears in the captain's search only after joining with the host key. Verify only the recipient can post a decision. With separate teams in the same public hunt, invite one player to both and submit both acceptances concurrently. One request should succeed and the other should return 409. Repeat with two recipients competing for a single available seat and confirm one registration is created. Repeat acceptance after kickoff for a team formed before kickoff and confirm the roster stays locked.
4. Inspect `SessionTeamRequest.status` and `SessionRegistration.teamId` in PostgreSQL. Confirm the accepted players have exactly one team per hunt and that requests and declines alone consume no seats.

Local verification applied all eleven migrations to a disposable PostgreSQL 17 database with PostGIS. `prisma migrate diff` reported no drift. The Nest HTTP walkthrough covered recipient authorization, retries, private and unlisted hunts, concurrent team acceptance, the last available seat and roster locks. Chrome with local fixture identities covered captain and recipient actions at 375 px and 1,280 px. Lint, typecheck, and the API and Webpack production builds passed. The default Turbopack build was blocked by a local CSS worker port restriction. Live Clerk validation remains pending.

## Phase 8 hints and retry policies

Apply migrations with `pnpm --filter @questera/api exec prisma migrate deploy`, then run `pnpm dev`. This adds `ChallengeHintReveal`; no provider configuration or dependencies change. Existing published snapshots retain unlimited attempts, no configured wait and no hints.

1. In Studio, edit a text challenge with automatic verification. Add two hints, enter **2** maximum attempts and **5** seconds between unsuccessful attempts. Save, reload and confirm the fields persist. Preview should show counts and rules without hint text or the expected answer. Publish and schedule a solo hunt and a team hunt from this version. Register with separate player accounts.
2. Open Play after kickoff. Confirm the first hint is initially hidden. Select **Reveal hint 1 of 2**, reload and confirm it stays visible. Reveal the second hint. On a team hunt, confirm the teammate sees the same revealed hints. Hint use must not advance the challenge or change standings.
3. With a valid player token, send `POST /api/v1/challenge-runs/<runId>/hints` with `{ "challengeId": "<active challenge UUID>", "index": 0 }`. Replay it: both responses should return the first hint while only one database row exists. Before revealing the first hint on another run, request index 1 and expect 409. An unrelated account gets 404; a missing token gets 401. New reveals before kickoff, after close, during cancellation or for a future challenge get 409. Progress must never include unrevealed hints, expected answers, review criteria or checkpoint coordinates.
4. Submit an incorrect answer. Confirm one attempt remains and the submission controls wait for five seconds. A new attempt sent directly during that wait gets 409. Replay the same submission UUID and answer: it returns the recorded result and spends no additional attempt. After the wait, submit the correct answer and confirm exactly one advancement.
5. On another team run, submit one wrong answer and wait. Have both teammates submit new wrong attempts concurrently. One should be recorded, the other should get 409, and both players should see no attempts remaining. The run stays on the same challenge. There is no reset, skip or host override.
6. For manual text review, submit, reject with feedback and verify the wait starts at rejection. Submit the final allowed attempt after the wait. Pending review must appear even with zero remaining attempts, and host approval must still advance the run. For a photo challenge with one allowed attempt, upload, replay the same image/UUID, reject, and verify a new upload receives 409 before storage.
7. For a GPS challenge with one allowed attempt, submit a stale reading, then an inaccurate reading, waiting at least five seconds between checks. Neither should consume the attempt. A fresh accurate reading outside the checkpoint radius consumes it. A further location request gets 409. GPS throttling remains five seconds even when the configured retry wait is zero.
8. Save a blank hint in a draft, then attempt publication: publication gets 400 until the hint is filled or removed. Also verify zero/fractional attempt limits, waits outside 0–3,600 seconds, more than five hints and hint text longer than 1,000 characters get 400. Republishing different rules must not change a session already pinned to the earlier version.

Run `pnpm lint`, `pnpm typecheck`, and `pnpm build`. If the documented Turbopack worker port restriction occurs, use `pnpm --filter @questera/api build` and `pnpm --filter @questera/web build --webpack`. Compare a disposable migrated database with the schema using `pnpm --filter @questera/api exec prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code`.

Local verification applied all twelve migrations to disposable PostgreSQL 17 with PostGIS and reported zero schema drift. A Nest HTTP walkthrough with local fixture accounts covered hint privacy and order, repeated and concurrent reveals, session timing, solo and team attempts, cooldowns, manual final-attempt approval, photo rejection/exhaustion, and GPS readings that do not count. Lint, typecheck, the API build and the Webpack web production build passed. The default Turbopack build still failed because its CSS worker could not bind a local port. Photo verification used in-memory fixture storage; live Clerk, real object storage and field verification remain pending.

## Phase 8 advanced progression

Use the same migration and development commands above. There are no new packages, environment variables or provider credentials. Existing publication snapshots default to `SEQUENTIAL`, required cards, no branch and empty conditions. Route choices and composite approvals are stored as ordinary attempts; this milestone reuses the hints migration and private photo pipeline.

1. In **Studio → Challenges**, choose **Sequential required challenges**, **Open exploration** or **Dependency unlocking**. Sequential keeps required cards ordered while letting players bypass optional cards. Open makes all applicable cards available. Dependency mode uses each card's **Progression rules → Unlock after** selections. Switching away from Dependency clears explicit unlock selections in the draft.
2. Add a required story, an optional story and a required ending. Publish, schedule and register. After the first story, both the optional card and ending should be selectable in Play. Complete the ending. **Finish hunt** should appear, or complete the optional card first for another point. Finishing prevents further submissions; repeating the finish request returns success. In Open mode, the ending should be playable before the first story.
3. In Dependency mode, add three evidence cards and a finale. Under **Unlock after**, choose ALL, ANY or **At least N selected challenges**, with N=2. Confirm the finale becomes available only after the appropriate number of approved evidence cards. A pending manual submission is not verified evidence. Send an attempt directly for the locked finale and expect 409.
4. Add a **Route choice** with **Garden** and **Museum** options before two route cards. Set each card's **Progression rules → Route** to the choice and its corresponding option. Add a common ending with an ALL dependency on both route cards. Publish and start a team hunt. Before choosing, route titles and clues must be absent from the progress response. Choosing Garden should expose only the Garden card; completing it unlocks the common ending. Race different choices from two teammates: one request succeeds, the other gets 409, with one approved choice row. The excluded card still gets 409 when submitted directly. For nested routes, put another choice inside one route and scope its children to that nested choice.
5. Add two optional evidence cards and one required **Composite evidence** card in Open mode. Select both cards under **Verified evidence**, then try ALL, ANY and N-of-M. Before the condition is met, Play shows evidence status without a submission action. Approving the last required evidence automatically verifies the composite in the same transaction. A composite may reference an earlier composite; confirm the cascade produces one approved attempt per composite. Include manual photo and GPS evidence to confirm pending review cannot satisfy a condition and PostGIS approval can. API clients cannot submit a composite acknowledgement themselves.
6. Add an ALL composite or dependency merge over both Garden and Museum evidence cards. The unchosen route is removed from the applicable condition. N-of-M uses the smaller of N and the selected route's evidence count. A composite still needs at least one applicable verified piece of evidence. An unconditional composite that references only Garden evidence must fail publication because the Museum route cannot complete it.
7. Check publication errors after moving a prerequisite below its dependent, removing a referenced card, duplicating a prerequisite, changing a route option, marking a choice optional or setting N above the selected count. A draft can preserve incomplete settings, but publication must return 400. Authoring more than 256 possible route paths also returns 400. Publication requires at least one required card outside a branch.
8. Open two player tabs in the same team and select different available challenges. Reveal a hint, reject a manual answer and let a retry wait expire on the non-default card. Its SSE URL must include `?challengeId=<selected UUID>` and refresh the authorized state. A new hint for a locked or excluded card gets 409. GET progress with an unavailable selection falls back to a playable card without revealing the requested card.
9. Submit the final required manual evidence before closing. Approve it after closing but before the review deadline. Composite verification must cascade and the run must finish when all required cards are verified and no review remains pending, even with optional cards outstanding. A pending optional submission prevents an explicit finish until resolved. Without pending review, players must use **Finish hunt** before closing if they leave optional work outstanding. New submissions before kickoff, after closing, after cancellation or after completion must be rejected.
10. Check **My Hunts**, the host **Roster** and **Results**. Verified counts and points include optional and composite cards, exclude unchosen routes, and never count a duplicate approval twice. My Hunts must show a finished branched run even when its verified count is lower than the authored card count. Ranked sessions retain points-first ordering, with completion time from kickoff breaking ties; hosts should author comparable route lengths.

Run `pnpm lint`, `pnpm typecheck`, `pnpm build` and the migration drift command above. Use the documented API and Webpack build fallback if Turbopack cannot start its CSS worker. Review the production output and use Chrome at 320, 390 and 1,440 CSS pixels for authoring, route choices, evidence status and completion. Browser identity tests use the local Clerk development instance; separate accounts need separate contexts. Real object storage and Bengaluru field checks remain release validation work.

Phase 8 completion verification (30 November 2026): lint and typecheck passed, as did the NestJS and Webpack production builds. The default Turbopack build remains blocked locally by its CSS worker's port restriction. All twelve migrations applied to disposable PostgreSQL 17/PostGIS with zero schema drift. A temporary Nest HTTP fixture completed 104 API/database checks covering authorization, optional finish, open exploration, ALL/ANY/N-of-M unlocking, concurrent team route selection, nested exclusions, route-aware merges, automatic mixed photo/GPS composite verification, closing-time cascades, duplicate approvals, retries, hints and publication validation. Fixture identities and in-memory photo storage were used for this isolated walkthrough.

The real local application was checked in Chromium using the existing `user1+clerk_test@example.com` development session at 320, 390 and 1,440 pixels. Studio saved, previewed and published an edited composite rule as version 2 while the scheduled version 1 retained its original ALL condition. Play selected a route, hid the other route, preserved `challengeId` in a 200 SSE stream, revealed a hint on the selected composite, automatically verified the composite with its evidence, and finished with an optional card outstanding. Database inspection confirmed three approved attempts, one hint reveal and a completion timestamp. No horizontal overflow was observed. The existing infrastructure and identity/private-evidence checks passed after repairing an older fixture's missing `submittedById`; no new automated tests were added. Real S3 media, two-account Clerk team concurrency and physical Bengaluru testing remain release checks.

For structured logging, Sentry account creation and verification, see [observability](observability.md).

## Map adventure verification

Apply migrations with `pnpm --filter @questera/api exec prisma migrate deploy` and start the apps with `pnpm dev`. Configure Google Maps as described above. Use a private session or an owner playtest and fictional test clues for these checks. Run `pnpm lint`, `pnpm typecheck` and `pnpm build`.

### Studio and publication

1. In **Studio → New experience**, select **Map adventure**. In **Route**, add two stops and save an incomplete draft. Reload Studio, reopen it and check the selection of experience format, order and fields.
2. Give each stop a title, arrival note and pin. Place one pin on the map and enter the other with the coordinate fields. Add an automatic text challenge and host-reviewed photo at the first stop and a story card at the second. If adding a GPS challenge, use deliberately different test coordinates for the stop pin and the private checkpoint.
3. Move a challenge within its stop. Move the stop up and down and confirm its challenges move with it. Try deleting a populated stop, cancel, and confirm the stop and challenges are still there.
4. Remove a pin and try to publish. Use the error link to return to the affected stop. Repeat with a missing arrival note, a stop with no required challenge and a required challenge with missing instructions. Fill the fields and publish. Send a draft through `POST /api/v1/studio` with interleaved stop IDs and expect publication to fail. Publish a Challenge List experience to verify its existing authoring flow.
5. In **Preview**, open the first clue and select **Simulate verification** once. Check that the second challenge appears at the first stop. Simulate that challenge and confirm the next stop appears. Select **Reset** and verify that only the first stop is visible. The preview is local to Studio and creates no run, attempt or hint-reveal rows.

### Private Play and API

1. Schedule a private team session and give two development test accounts access to one team. Open each account in a separate Chrome context. Start the run, then republish the experience with a different route order or title. Confirm the existing run uses its scheduled version and a newly scheduled session uses the new version.
2. With a participant bearer token, inspect `GET /api/v1/challenge-runs/<runId>`. Compare the payload before and after revealing the next stop. Make a request with `?challengeId=<futureChallengeId>` before revealing the stop. The future stop ID, coordinates, note and clue must be absent from both early responses. A direct `POST /api/v1/challenge-runs/<runId>/attempts` for that challenge must return 409. Check missing and unrelated participant credentials for 401 and 404 respectively.
3. Open the first clue and submit a wrong answer. Verify that progress stays at the first stop and retry feedback appears alongside the clue. Submit the right answer and confirm the photo challenge opens at the same stop. Submit a photo and check that both teammates see the pending review. Reject it with feedback in **Live**, then resubmit and approve. Confirm that the next pin appears once, the submitting player returns to the map, and the teammate receives a live announcement with focus left on their current control.
4. In the API, resend an attempt with the same ID and body, then inspect PostgreSQL for one row and one advancement. Submit simultaneous requests with different IDs for one available required challenge and confirm only one can verify it. Inspect the progression response and its event stream after approvals. Check that no response contains expected answers or private checkpoint geometry. Repeat the main reveal flow in a solo session.
5. At 375 px, navigate the stop list with Tab and activate **Open clue** with Enter. Confirm the clue is below the map, and **Walking directions** opens a Google Maps walking route for the selected pin. While one account is offline, advance with the other and confirm the first catches up on reconnect. Reload and confirm revealed pins persist without animating again. Emulate reduced motion and reveal the next pin. Disable the map ID or block the Maps script and complete a hunt from the stop list.
6. Let the session close while a submission is pending. Confirm Play retains revealed stops and offers no new submissions, hints or finish action. Check that Live can still decide the pending photo until the review deadline, with any resulting new pin read-only. Verify a completed run shows its saved pins and completion in Play and My Hunts.

### Lalbagh field pilot

Before wider rollout, have a Gamemaster walk the route and choose pins reachable from public paths, write arrival notes and schedule *The Missing Seed Ledger* privately. Follow the Glass House, Bandstand and lake sequence in the [roadmap](roadmap.md#map-adventures). Have a player complete the hunt on a phone without coaching. Record where the Gamemaster or player gets stuck, whether each pin can be approached safely on foot, and whether the player can resume after switching to directions or losing connectivity.

### Local verification on 1 December 2026

Lint, typecheck and build passed. PostgreSQL applied the draft migration and retained the existing published snapshots. The signed-in Studio check covered incomplete draft reload, stop reordering, step-by-step simulation, preview reset and focus from publication errors. Private Clerk development sessions in separate Chromium contexts covered version pinning, early submission rejection, future-stop and GPS coordinate privacy, mobile keyboard play with the map unset, wrong answers, real photo upload and host review, teammate refresh and focus, reconnect and GPS completion. PostgreSQL recorded one attempt when the winning submission was replayed after a concurrent submission. A separate solo session confirmed read-only Play and a permitted photo approval after closing.

The local Google Maps key with `DEMO_MAP_ID` rendered live pins, accepted pin placement in Studio and animated each new pin once in Play. Reload restored pins without animation. Reduced motion suppressed the animation, and blocking the Maps script left the stop list and its clue controls usable. The deployment map ID and the Lalbagh field pilot remain pending.
