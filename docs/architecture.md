# Architecture

Next.js renders the development status page at `/status` on request and fetches the versioned NestJS REST endpoint at the configured API origin. A shared Zod contract defines the health response. The API checks PostgreSQL with a Prisma raw query and returns 503 when the query fails. Builds require neither a database nor an API process.

Run both application processes in WSL or use the optional Compose profiles. The local PostgreSQL database has a persistent volume, and Prisma owns schema migrations. Production runs the web and API as separate containers on the Pi.

Clerk handles identity and Google OAuth. The Next.js proxy initializes Clerk request state. Each protected page checks the session before rendering its content or making API calls and redirects signed-out visitors to sign-in. The Profile server component forwards the Clerk session token as a bearer token to `GET /api/v1/me`. NestJS independently verifies the session and requires a configured Clerk issuer and an allowed frontend origin. Next.js calls the API server-side, so this flow needs no browser CORS policy.

The first successful profile request provisions an internal UUID and maps it to a verified issuer and subject. A composite key and a PostgreSQL transaction lock make repeated and concurrent requests converge on one internal ID. The initial display name comes from Clerk. Every member has Player and Gamemaster capabilities. Administrator privileges come from the server-owned database role, which defaults to `MEMBER`.

As the product grows, NestJS remains a modular monolith and owns application authorization, validation, timing, progression and scoring. Experiences are reusable definitions. Scheduled sessions pin immutable published versions. Represent city configuration and IANA time zones as data. Separate challenge presentation, input, verification, progression and scoring. Store evidence privately in object storage and keep metadata in PostgreSQL.

## Experience Studio

Next.js serves Studio at `/studio`. Its Server Actions relay draft saves and publication to NestJS with the current Clerk session. The versioned API uses `GET /api/v1/studio` to return enabled cities and the caller’s experiences, and `POST /api/v1/studio` to save or publish a draft. Both responses use private, no-store caching. The API derives ownership from the authenticated internal user.

PostgreSQL stores city configuration, the current experience draft and numbered publication snapshots. The draft and snapshot use JSONB to preserve format, stop order, challenge order and type-specific configuration. Saves include the draft revision, which the API checks alongside ownership in the update. Publication validates the complete draft and creates a snapshot in the same transaction as the revision and version increment. Sessions reference the composite experience/version key.

Studio’s author-only preview uses a projection that omits expected answers, tolerance, reviewer criteria and GPS checkpoint settings. Drafts and snapshots remain behind author authorization. Cover images use optional public HTTPS URLs loaded by the browser. Gameplay, session discovery and private media uploads enter in later phases.

## Web presentation

Public and authenticated routes share the Tailwind theme and component styles in `apps/web/app/globals.css`. Server and client routes reuse the headings, panels, empty states and status badges in `page-ui.tsx`, plus the shared button and form styles. Web routes import icons directly from Lucide React. The signed-in account menu provides Player and Gamemaster workspace links. The current route determines the workspace, including direct links to Studio and Sessions. Each workspace has its own destinations in the collapsible desktop sidebar and safe-area-aware mobile bottom bar. A browser cookie stores the desktop sidebar preference for server rendering. Explore and My Hunts share decorative WebP covers chosen from the session ID. Studio uses the same form styles and keeps its editor layout local to the route.

The authenticated avatar opens a Questera popover with workspace links, a link to `/profile` and sign-out for the current Clerk session. Questera renders the Profile page using the signed-in Clerk user and session resources. Clerk handles name updates and device sign-out. The page loads Questera capabilities independently from `GET /api/v1/me`.

### Challenge engine

The Phase 3 playtest API lets the experience owner start a private run pinned to a published version. The progress endpoint exposes one selected available challenge and a list of available, pending and verified challenge titles. Attempts use client-generated UUIDs for retries. PostgreSQL locks the run during submission and review so the attempt status and progression commit together. Text matching trims whitespace and ignores case. Numeric answers use the published tolerance. Multiple-choice answers must match a published option.

Playtest commands, progress reads, uploads, submissions and review decisions use authenticated HTTP. PostgreSQL stores the submission and review state. After a commit, SSE notifies the Gamemaster and the affected participants to refresh their authorized views. Clients refresh their snapshots on connect and reconnect. Private evidence is retrieved separately through authorized media access.

### Scheduled solo sessions

The scheduling API pins an owner's session to a published experience version. Public discovery exposes session details, seat counts, and whether the current player has registered. Private registration requires a random invitation code whose digest is stored in PostgreSQL. Registration locks the session before checking capacity and writes at most one registration per account. With late entry enabled, new registrations can continue until the closing time.

Each solo registration can create one challenge run for its own session, even when multiple sessions use the same experience version. The API checks kickoff on first start and checks the closing time before accepting a new attempt. Saved progress remains readable after closing. The session host can resolve pending manual attempts until the review deadline.

## Phase 5 evidence and live review

The web app forwards same-origin upload and media requests to NestJS with a Clerk session token. NestJS authorizes the run or hosted session before reading image bytes. PostgreSQL binds each evidence object to a specific run and attempt. A run row lock serializes submissions, reviews and progression. S3 writes use unique object keys, and lifecycle expiration removes objects left behind by failed commits or replaced references. Gamemaster reference photos belong to a hosted session and a manual photo challenge in its pinned version.

Gamemaster Overview and Sessions use the authenticated hosted-session list with server-derived status, review deadlines and seat counts. The hosted session page reads timing, meeting point, roster, queue and recent activity through the host-only live snapshot. Upcoming sessions open in Setup, active sessions and open review periods open in Review, and finished sessions open their standings or roster. The session page shows the appropriate sharing controls based on server-side registration timing and visibility. Player and host SSE connections authorize an initial snapshot, compare committed snapshots every 2.5 seconds and send refresh signals when state changes. The browser reloads its authorized view on each signal and initial connection. Streams reconnect periodically to renew the Clerk session token. Evidence bytes are fetched separately from the authenticated media routes.

## Phase 6 GPS checkpoints

Studio stores the checkpoint coordinates, discovery radius and maximum reported location error in the private draft and its immutable publication snapshot. Google Maps loads in the authoring editor on demand. Players see the active challenge title and clue and send a single browser reading through a Next.js server action to the authorized run endpoint.

The API locks the run, authorizes its player, checks session timing and the active checkpoint, and accepts one well-formed location check per run every five seconds. Readings can be at most 30 seconds old or five seconds ahead of the server clock. Once the reported accuracy meets the configured threshold, PostGIS compares the reading against the radius in meters. The attempt stores its result and server timestamp. A successful attempt advances the run in the same transaction. Retrying the same attempt ID on the same checkpoint returns its saved result, even after advancing. The API discards the submitted coordinates, accuracy and device timestamp after verification and returns a result code without distance or direction. Browser location is suitable for casual gameplay and can be spoofed.

## Phase 7 teams, standings and moderation

The Schedule hunt action on a published Studio card pins the latest published version. Session options record participation format, competition policy and review minutes. The card also links to sessions open for registration. Hosts select the session and use Setup to copy or replace a key. A public join key is the session ID. A private join key combines the session ID and invitation code with a dot. Hosts can replace a private code while registration is open. The replacement updates the stored digest under the same session lock used by registration and preserves existing registrations.

Each participant registers for an individual seat. For team sessions, the registration also records team membership. The team captain is a registered participant and can issue a reusable code that replaces any previous code. PostgreSQL stores its digest. A pre-kickoff team's roster locks at kickoff. When late entry is enabled, a new team formed during play can accept members until its first start or session close, whichever comes first.

Registered players forming a team and captains with an open roster can search Questera accounts by display name. The search exposes only matching display names and account IDs. A direct request belongs to one team and one recipient, and each team can request the same player once. Only the recipient can accept or decline it. Sending leaves membership and seat counts untouched. Acceptance checks the session and roster under the same lock as ordinary registration and joins the team in that transaction. If needed, acceptance also claims a seat in a listed public hunt. For a private or unlisted hunt, the recipient needs an existing registration. Joining any team closes competing requests for the same hunt.

A team shares one run per session. Composite foreign keys bind memberships and runs to a team in the same session. The run row lock serializes all teammates' submissions and host decisions. Attempts record the submitting player, and final progression records the server's completion timestamp. Registration, roster changes, run creation and moderation lock the session exclusively. Gameplay holds a shared session lock before locking the run. Live and results take the exclusive session lock when reading standings, so a final read includes any in-flight submissions or reviews accepted before the deadline.

Completion-only hunts expose each entry's progress and completion. Fastest-finish standings award one point per completed challenge. Entries that started sort by points and, for finishers, by elapsed time from scheduled kickoff to final verification. Manual review time counts. Exact ties share rank. Hosts see provisional standings until the review deadline. Registered participants can open final standings after that deadline. Manual submissions still pending at the cutoff remain on record and earn no points. The API treats them as expired and closes the review queue without a background job.

Administrator authorization uses the internal user role. Unlisting removes an open public session from Explore and closes new session registrations. Cancellation closes gameplay and review and suppresses standings. The API allows cancellation before the review deadline and records each moderation action, administrator, reason and timestamp in the same transaction as the change. Moderators can view session metadata and moderation history. The host retains exclusive access to private evidence and reference photos.

## Phase 8 hints and retry policies

Challenge drafts and immutable publication snapshots include `hints` (up to five strings, each at most 1,000 characters) and `rules.maxAttempts` (null for unlimited, otherwise 1–1,000) plus `rules.retryDelaySeconds` (0–3,600). Existing snapshots parse with no hints, unlimited attempts and no configured wait. An incomplete hint can be saved in a draft but must be filled or removed before publication. The Challenge List preview shows hint counts and retry settings. The interactive map preview lets the author read the draft's hints on the selected clue.

`POST /api/v1/challenge-runs/:runId/hints` takes `{ challengeId, index }`, using a zero-based index. Participant authorization and the session/run locks used by submissions protect reveals. New reveals require an active challenge and an active session, and must follow the saved order. `ChallengeHintReveal` stores one row per run/challenge/index with the revealing user and server timestamp. Replaying a reveal returns its saved hint, including after advancing or session close. Progress reads expose the current challenge's revealed hints and total count; unrevealed text stays private. A team shares its run's reveals. Hints have no effect on scoring or completion.

The API derives retry state from committed attempts under the run lock. Every accepted answer or photo submission counts once, including one pending manual review; malformed requests, duplicate IDs, and stale or inaccurate GPS readings do not consume attempts. A valid GPS reading outside the radius counts. A rejected manual submission starts its wait at the review timestamp; automatic rejections use their submission timestamp. The GPS five-second rate limit still applies independently. Text, photo and GPS endpoints enforce the same attempt budget and configured wait before recording a new attempt. Photo uploads check both before decoding and again before storage. An existing attempt ID can replay its saved result without consuming another attempt. A host may decide a pending final attempt even when the budget is exhausted. Review deadlines still apply.

Play displays remaining attempts, revealed hints, waits and exhaustion. SSE snapshot changes refresh teammates' views and restore the submission controls when the server's wait expires. Exhaustion preserves that challenge without a completion; other available challenges remain playable. There is no reset or host override. Publication edits affect only new versions.

## Phase 8 advanced progression

Snapshots now carry `progression` (`SEQUENTIAL`, `OPEN`, `DEPENDENCY`). Each challenge has `optional`, `branch` (null or `{ challengeId, option }`), `unlock` and `verification` conditions. A condition contains unique earlier `challengeIds`, `mode` (`ALL`, `ANY`, `N_OF_M`) and `count` (1–30). Defaults retain sequential, required challenges with no branch or explicit dependencies. Drafts may contain incomplete references; publication rejects stale/forward/self references, invalid counts, optional route choices and routes that cannot reach their challenges. Publication walks every possible route with successful evidence, capped at 256 paths for bounded validation. Reordering or deleting referenced cards may require fixing their conditions before publication.

`CHOICE` uses 2–8 unique options and approve-on-submission verification. Its first accepted answer permanently selects a route for the shared run. A challenge on another route is excluded, including descendants of an excluded nested choice. A route whose choice is undecided stays locked. Branch merges ignore excluded prerequisite IDs; N-of-M requires the smaller of N and the applicable prerequisite count. An empty applicable unlock condition succeeds. Composite verification requires at least one actual applicable piece of verified evidence, so publication rejects an unconditional composite that would have no evidence on a route.

Sequential progression requires all earlier applicable required challenges to be verified; optional challenges never block later cards. Open exploration exposes every applicable challenge. Dependency progression checks each challenge's explicit unlock condition; no prerequisites means immediately available. `COMPOSITE` challenges use automatic verification and their `verification` condition combines individually approved evidence challenges, including mixed private photo and GPS evidence. They take no additional player input. Under the run lock, the API creates approved composite attempts when their evidence condition is met, repeats for newly unlocked composites, and commits the entire cascade with the triggering submission or review. The attempt records the triggering evidence submitter, including for host review. No private answer, photo or coordinate enters the condition projection.

Progression derives completed IDs, pending review and route decisions from committed attempts, rather than treating a list index as game state. `ChallengeRun.position` now caches the number of distinct verified challenges for roster progress and one-point-per-challenge standings; it never indexes a challenge. `completedAt` determines completion in Play, My Hunts and the host roster. Automatic completion occurs when all applicable challenges are verified. `POST /api/v1/challenge-runs/:runId/finish` lets a participant finish earlier when all applicable required challenges are verified and no submission is pending. It checks session timing under the existing session/run locks, records the server time and prevents subsequent new submissions. Duplicate finish requests and existing attempt IDs replay safely. A closing-time host decision also completes a run whose required work is verified and whose pending reviews are resolved, including composite cascades. Players should finish before closing if they leave optional work outstanding without a pending decision.

Optional challenges and composite completions each earn one point. Excluded routes and unrevealed hints earn none. Fastest-finish keeps the existing points-first ranking and uses kickoff-to-completion elapsed time to break finisher ties. Hosts should author comparable route lengths for ranked hunts. There are no hint penalties or inventory rewards in this milestone.

`GET /api/v1/challenge-runs/:runId?challengeId=<UUID>` selects an available or pending challenge without changing shared state; unavailable IDs fall back to an authorized available challenge. Locked and excluded cards expose neither titles nor instructions. Completed cards expose titles and completion only. The selected composite's evidence list exposes completion indicators and authorized titles, with a generic label for locked evidence. The SSE endpoint accepts the same optional query; Next.js forwards it so non-default challenges refresh hints, feedback and cooldowns correctly. The host roster summarizes multiple open challenges instead of indexing by completed count. No new provider, dependency or persistence table is needed beyond the hints migration: snapshots and attempts already persist these rules and decisions.

## Map adventures

Studio chooses the experience `format` at creation. `CHALLENGE_LIST` is the default when older snapshots omit the field. A `MAP_ADVENTURE` stores ordered `stops` in the draft and publication JSONB. Each stop has its own UUID, title, arrival note and pin coordinates. Challenges reference it with `stopId`. Publication requires at least two complete stops, each with a required challenge. Challenges must be grouped in stop order and use sequential progression. The migration fills in the format and stop array on existing drafts. Published snapshots keep their original contents and session version references.

The authenticated Play endpoint derives `revealedStops` from the committed attempts under the same locks used for submissions and host review. Its response contains the revealed prefix of the route and the available, pending and verified challenge links for those stops. Only an authorized selected clue carries instructions and revealed hints. Future stops, locked challenges, answers and GPS verification coordinates stay on the API. Participants can see each pin's coordinates once revealed. GPS checkpoints use separate coordinates for verification.

Play refreshes through the existing run event stream. It centers on the latest stop and keeps completed stops selectable. The mounted player layout announces and animates newly revealed pins. Initial loads show saved progress immediately. Studio's interactive preview uses the same layout and progression policy with simulated approvals held in browser state.

The Studio route editor and Play share the existing Google Maps loader. Advanced Markers use the configured JavaScript map ID. A stop list and Google Maps walking links remain available if the embedded map fails, and Studio can place pins by entering coordinates. GPS verification remains a separate server-side challenge.

## Progressive web app

Next.js serves `app/manifest.ts` at `/manifest.webmanifest`, with a stable origin-relative `/` application ID, `/my-hunts` start URL, standalone display and committed PNG icons. `PwaProvider` lives in the root layout so it retains the browser’s deferred installation event across client navigation. Account offers installation when the browser provides that event and otherwise explains browser-menu installation. Installation is optional and is initiated by the user; there are no push subscriptions.

In production, the provider registers the root-scoped `/sw.js` with `updateViaCache: none`. The worker caches only `/offline.html`, a public document with inline styles and no application scripts, identity, clues or media. Same-origin GET document navigations go to the network first and use that fallback only when the network fetch throws. HTTP error responses pass through. Server Actions, API calls, RSC requests, SSE, photos and external provider requests bypass the worker. Nothing is queued for background replay. An already-open page still uses its existing submission errors and refresh behavior when connectivity drops.

The worker’s cache is versioned and activation removes only older caches with its own prefix. Bump the cache version in `sw.js` when changing the reconnect document. Updates wait for existing controlled tabs to close; there is no forced activation or mid-hunt reload. The worker script uses no-store headers and a self-only script policy. The web server also sends nosniff, frame denial and strict-origin referrer headers. Development does not register a worker; verify with a production build on localhost or HTTPS. See [PWA verification](pwa.md).

## Portable deployment

```mermaid
flowchart LR
  B[Browser] --> T[Cloudflare Tunnel]
  B --> C[Clerk]
  T --> P[Traefik on Pi]
  P --> W[Next.js container on Pi]
  P --> A[NestJS container on Pi]
  W -->|Bearer over public API HTTPS origin| T
  A -->|Prisma and pg| D[PostgreSQL and PostGIS]
  A -->|S3 adapter| S[Private storage]
  A -->|Verify and fetch identity profile| C
  C -->|Signed deletion webhook| T
```

Questera is a modular monolith. Nest controllers retain gameplay orchestration and validation. Prisma and PostgreSQL provide persistence, locks and transactions. The identity provider port returns an issuer and subject. The database maps those to application user UUIDs. The object storage port stores bytes under stable keys. Runtime configuration selects infrastructure implementations and deployment config wires networking independently.

SSE streams poll database snapshots per connection and reconnect after roughly 20 seconds. Replica restarts lose open streams and the in-process signing key cache. Persistent state stays in PostgreSQL and private object storage, so sticky sessions and Redis are unnecessary. Media writes and DB commits cannot be atomic across providers. Failed transactions can leave unreferenced objects; inventory evidence and reference keys before orphan cleanup and allow a safety window for in-flight writes.

Production uses separately configured PostgreSQL and private S3-compatible storage. Each PR preview runs an isolated Compose project with its own PostGIS and SeaweedFS volumes and reaches its API over a private Docker network. Tailscale serves the preview web port. GitHub builds the images and operators select production releases. Local development uses its own Compose project. See the [Pi deployment runbook](pi-deployment-runbook.md).

See [infrastructure](infrastructure.md), [deployment](deployment.md), [provider migration](provider-migration.md), and [backup and recovery](backup-and-recovery.md).

## Shared interface system

The authenticated AppShell owns the visible Player/Gamemaster switch and responsive navigation. Role attributes select semantic accent tokens; shared headings, forms, buttons, panels, badges and session summaries keep a single component vocabulary. Explore filters public metadata locally while registration and gameplay remain server actions backed by API authorization. No private challenge data enters discovery filters. See [design system](design-system.md) for component ownership and terminology.

Application telemetry uses a small provider-neutral workspace interface with per-app Sentry adapters and JSON server logs. Request correlation uses AsyncLocalStorage in the API. Privacy filtering precedes export; framework tracing remains adapter-specific. See [observability](observability.md).
