# Architecture

Next.js renders the development status page at `/status` on request and fetches the versioned NestJS REST endpoint at the configured API origin. A shared Zod contract defines the health response. The API checks PostgreSQL with a Prisma raw query and returns 503 when the query fails. Builds require neither a database nor an API process.

Run both application processes in WSL or use the optional Compose profiles. The local PostgreSQL database has a persistent volume, and Prisma owns schema migrations. Production deploys the applications independently.

Clerk handles identity and Google OAuth. The Next.js proxy initializes Clerk request state. Each protected page checks the session before rendering its content or making API calls and redirects signed-out visitors to sign-in. The Profile server component forwards the Clerk session token as a bearer token to `GET /api/v1/me`. NestJS independently verifies the session and requires a configured Clerk issuer and an allowed frontend origin. Next.js calls the API server-side, so this flow needs no browser CORS policy.

The first successful profile request provisions an internal UUID and maps it to a verified issuer and subject. A composite key and a PostgreSQL transaction lock make repeated and concurrent requests converge on one internal ID. The initial display name comes from Clerk. Every member has Player and Gamemaster capabilities. Administrator privileges come from the server-owned database role, which defaults to `MEMBER`.

As the product grows, NestJS remains a modular monolith and owns application authorization, validation, timing, progression and scoring. Experiences are reusable definitions. Scheduled sessions pin immutable published versions. Represent city configuration and IANA time zones as data. Separate challenge presentation, input, verification, progression and scoring. Store evidence privately in object storage and keep metadata in PostgreSQL.

## Experience Studio

Next.js serves Studio at `/studio`. Its Server Actions relay draft saves and publication to NestJS with the current Clerk session. The versioned API uses `GET /api/v1/studio` to return enabled cities and the caller’s experiences, and `POST /api/v1/studio` to save or publish a draft. Both responses use private, no-store caching. The API derives ownership from the authenticated internal user.

PostgreSQL stores city configuration, the current experience draft and numbered publication snapshots. The draft and snapshot use JSONB to preserve challenge order and type-specific configuration. Saves include the draft revision, which the API checks alongside ownership in the update. Publication validates the complete draft and creates a snapshot in the same transaction as the revision and version increment. Future sessions can reference the composite experience/version key.

Studio’s author-only preview uses a projection that omits expected answers, tolerance, reviewer criteria and GPS checkpoint settings. Drafts and snapshots remain behind author authorization. Cover images use optional public HTTPS URLs loaded by the browser. Gameplay, session discovery and private media uploads enter in later phases.

## Web presentation

Public and authenticated routes share the Tailwind theme and component styles in `apps/web/app/globals.css`. Server and client routes reuse the headings, panels, empty states and status badges in `page-ui.tsx`, plus the shared button and form styles. Web routes import icons directly from Lucide React. The signed-in account menu provides Player and Gamemaster workspace links. The current route determines the workspace, including direct links to Studio and Sessions. Each workspace has its own destinations in the collapsible desktop sidebar and safe-area-aware mobile bottom bar. A browser cookie stores the desktop sidebar preference for server rendering. Explore uses the Bengaluru destination artwork and shows registration, timing and meeting details in hunt cards. Studio uses the same form styles and keeps its editor layout local to the route.

The authenticated avatar opens a Questera popover with workspace links, a link to `/profile` and sign-out for the current Clerk session. Questera renders the Profile page using the signed-in Clerk user and session resources. Clerk handles name updates and device sign-out. The page loads Questera capabilities independently from `GET /api/v1/me`.

### Challenge engine

The Phase 3 playtest API lets the experience owner start a private run pinned to a published version. It exposes only the current challenge through the progress endpoint. Attempts use client-generated UUIDs for retries. PostgreSQL locks the run during submission and review so the attempt status and sequential progress commit together. Text matching trims whitespace and ignores case. Numeric answers use the published tolerance. Multiple-choice answers must match a published option.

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

## Portable deployment

```mermaid
flowchart LR
  B[Browser] --> W[Next.js on Vercel]
  B --> C[Clerk]
  W -->|Bearer over HTTPS| T[Cloudflare Tunnel]
  T --> P[Traefik on Pi]
  P --> A[NestJS container]
  A -->|Prisma and pg| D[Supabase PostgreSQL and PostGIS]
  A -->|S3 adapter| S[Private storage]
  A -->|Verify and fetch identity profile| C
  C -->|Signed deletion webhook| T
```

Questera is a modular monolith. Nest controllers retain gameplay orchestration and validation. Prisma and PostgreSQL provide persistence, locks and transactions. The identity provider port returns an issuer and subject. The database maps those to application user UUIDs. The object storage port stores bytes under stable keys. Runtime configuration selects infrastructure implementations and deployment config wires networking independently.

QA places SeaweedFS on the same Pi as the API with a capped storage filesystem. The API reaches it over private HTTPS on a dedicated Docker network. Production uses the same S3 adapter with Cloudflare R2.

SSE streams poll database snapshots per connection and reconnect after roughly 20 seconds. Replica restarts lose open streams and the in-process signing key cache. Persistent state stays in PostgreSQL and private object storage, so sticky sessions and Redis are unnecessary. Media writes and DB commits cannot be atomic across providers. Failed transactions can leave unreferenced objects; inventory evidence and reference keys before orphan cleanup and allow a safety window for in-flight writes.

See [infrastructure](infrastructure.md), [deployment](deployment.md), [provider migration](provider-migration.md), and [backup and recovery](backup-and-recovery.md).
