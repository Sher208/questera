# Architecture

Next.js renders the development status page at `/status` on request and fetches the versioned NestJS REST endpoint at the configured API origin. A shared Zod contract defines the health response. The API checks PostgreSQL with a Prisma raw query and returns 503 when the query fails. Builds require neither a database nor an API process.

Run both application processes in WSL or use the optional Compose profiles. The local PostgreSQL database has a persistent volume, and Prisma owns schema migrations. Production deploys the applications independently.

Clerk handles identity and Google OAuth. The Next.js proxy initializes Clerk request state. Each protected page checks the session before rendering its content or making API calls and redirects signed-out visitors to sign-in. The Profile server component forwards the Clerk session token as a bearer token to `GET /api/v1/me`. NestJS independently verifies the session and requires a configured Clerk issuer and an allowed frontend origin. Next.js calls the API server-side, so this flow needs no browser CORS policy.

The first successful profile request provisions an internal UUID and maps it to a verified issuer and subject. A composite key and a PostgreSQL transaction lock make repeated and concurrent requests converge on one internal ID. The initial display name comes from Clerk. Every member has Player and Gamemaster capabilities. Administrator privileges come from the server-owned database role, which defaults to `MEMBER`.

As the product grows, NestJS remains a modular monolith and owns application authorization, validation, timing, progression and scoring. Experiences are reusable definitions. Scheduled sessions pin immutable published versions. Represent city configuration and IANA time zones as data. Separate challenge presentation, input, verification, progression and scoring. Store evidence privately in object storage and keep metadata in PostgreSQL.

## Experience Studio

Next.js serves Studio at `/studio`. Its Server Actions relay draft saves and publication to NestJS with the current Clerk session. The versioned API uses `GET /api/v1/studio` to return enabled cities and the caller’s experiences, and `POST /api/v1/studio` to save or publish a draft. Both responses use private, no-store caching. The API derives ownership from the authenticated internal user.

PostgreSQL stores city configuration, the current experience draft and numbered publication snapshots. The draft and snapshot use JSONB to preserve challenge order and type-specific configuration. Saves include the draft revision, which the API checks alongside ownership in the update. Publication validates the complete draft and creates a snapshot in the same transaction as the revision and version increment. Future sessions can reference the composite experience/version key.

Studio’s author-only preview uses a projection that omits expected answers, tolerance, reviewer criteria and GPS checkpoint settings. Drafts and snapshots remain behind author authorization. Cover images use optional public HTTPS URLs loaded by the browser.

## Web presentation

Public and authenticated routes share the Questera wordmark, typography, palette, buttons and panel styles in the web app. Explore and Studio share a destination feature, and sign-in uses the same destination artwork beside the Clerk form on desktop. Studio keeps its editor and experience card styles local to that route.

The authenticated avatar menu opens `/profile` for account management. Questera renders the account UI using the signed-in Clerk user and session resources. Clerk handles name updates and device sign-out. The page loads Questera capabilities independently from `GET /api/v1/me`.

### Challenge engine

The playtest API lets the experience owner start or resume a private run pinned to a published version. It exposes only the current challenge through the progress endpoint. Attempts use client-generated UUIDs for retries. PostgreSQL locks the run during submission and review so the attempt status and progress commit together. Text matching trims whitespace and ignores case. Numeric answers use the published tolerance. Multiple-choice answers must match a published option.

Playtest commands and progress reads use HTTP. Phase 5 will use authenticated HTTP for uploads, submissions and review decisions. PostgreSQL stores the submission and review state. After a commit, session-scoped SSE notifies the Gamemaster and the affected player to refresh their authorized views. The client refreshes the session snapshot on connect and reconnect. Private evidence is retrieved separately through authorized media access. Phase 7 extends the dashboard to shared team progress.

### Scheduled solo sessions

The scheduling API pins an owner's session to a published experience version. Public discovery exposes session details and seat counts. Private registration requires a random invitation code whose digest is stored in PostgreSQL. Registration locks the session before checking capacity and writes at most one registration per account. With late entry enabled, new registrations can continue until the closing time.

Each registration can create one challenge run for its own session, even when multiple sessions use the same experience version. The API checks kickoff on first start and checks the closing time before accepting a new attempt. Saved results remain readable after closing. The session host can resolve pending manual attempts through the review API, including after closing.

## Phase 5 evidence and live review

The web app forwards same-origin upload and media requests to NestJS with a Clerk session token. NestJS authorizes the run or hosted session before reading image bytes. PostgreSQL binds each evidence object to a specific run and attempt. A run row lock serializes submissions, reviews and progression. S3 writes use unique object keys, and lifecycle expiration removes objects left behind by failed commits or replaced references. Gamemaster reference photos belong to a hosted session and a manual photo challenge in its pinned version.

The hosted dashboard reads the roster, queue and recent activity from PostgreSQL. Player and host SSE connections authorize an initial snapshot, compare committed snapshots every 2.5 seconds and send refresh signals when state changes. The browser reloads its authorized view on each signal and initial connection. Streams reconnect periodically to renew the Clerk session token. Evidence bytes are fetched separately from the authenticated media routes.

## Phase 6 GPS checkpoints

Studio stores the checkpoint coordinates, discovery radius and maximum reported location error in the private draft and its immutable publication snapshot. Google Maps loads in the authoring editor on demand. Players see the active challenge title and clue and send a single browser reading through a Next.js server action to the authorized run endpoint.

The API locks the run, authorizes its player, checks session timing and the active checkpoint, and accepts one well-formed location check per run every five seconds. Readings can be at most 30 seconds old or five seconds ahead of the server clock. Once the reported accuracy meets the configured threshold, PostGIS compares the reading against the radius in meters. The attempt stores its result and server timestamp. A successful attempt advances the run in the same transaction. Retrying the same attempt ID on the same checkpoint returns its saved result, even after advancing. The API discards the submitted coordinates, accuracy and device timestamp after verification and returns a result code without distance or direction. Browser location is suitable for casual gameplay and can be spoofed.

## Player-selected branching

Challenge order determines the start and the default transition to the following challenge. Authors can select a later challenge as the destination on completion. A `ROUTE_CHOICE` offers two labeled destinations. Publication requires distinct labels, distinct destinations, forward-only transitions and a reachable path to every challenge. The last challenge is the shared finish. Studio uses React Flow to show the same routes authors configure in the forms, and the draft preview follows those transitions when authors simulate completion or choose a route.

Questera resolves the destination from the run's immutable snapshot. Route submissions use the existing attempt endpoint with `answer` set to the selected label. Player progress returns the active challenge and its available labels. Future clues and destination IDs stay in the private snapshot. The run transaction records the attempt, increments the completed challenge count in `position`, and sets `activeChallengeId` to the next challenge. A zero count starts at the first challenge and a null active ID after the first completion marks the finish. The migration backfills active IDs for existing in-progress runs. Play and Live show actual completed counts for branching hunts, and My Hunts uses the run's finish state.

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
