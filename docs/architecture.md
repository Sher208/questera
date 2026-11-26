# Architecture

Next.js renders the development status page at `/status` on request and fetches the versioned NestJS REST endpoint over loopback. A shared Zod contract defines the health response. The API checks PostgreSQL with a Prisma raw query and returns 503 when the query fails. Builds require neither a database nor an API process.

Run both application processes in WSL. Compose manages PostgreSQL with a persistent local volume. Prisma owns schema migrations. The first migration adds the internal user table.

Clerk handles identity and Google OAuth. The Next.js proxy initializes Clerk request state. Each protected page checks the session before rendering its content or making API calls and redirects signed-out visitors to sign-in. The Profile server component forwards the Clerk session token as a bearer token to `GET /api/v1/me`. NestJS independently verifies the session and requires a configured Clerk issuer and an allowed frontend origin. The API listens on loopback and Next.js calls it server-side, so this flow needs no browser CORS policy.

The first successful profile request provisions a PostgreSQL user keyed by the verified Clerk subject. A unique index and database upsert make repeated and concurrent requests converge on one internal ID. The initial display name comes from Clerk. Every member has Player and Gamemaster capabilities. Administrator privileges come from the server-owned database role, which defaults to `MEMBER`.

As the product grows, NestJS remains a modular monolith and owns application authorization, validation, timing, progression and scoring. Experiences are reusable definitions. Scheduled sessions pin immutable published versions. Represent city configuration and IANA time zones as data. Separate challenge presentation, input, verification, progression and scoring. Store evidence privately in object storage and keep metadata in PostgreSQL.

## Experience Studio

Next.js serves Studio at `/studio`. Its Server Actions relay draft saves and publication to NestJS with the current Clerk session. The versioned API uses `GET /api/v1/studio` to return enabled cities and the caller’s experiences, and `POST /api/v1/studio` to save or publish a draft. Both responses use private, no-store caching. The API derives ownership from the authenticated internal user.

PostgreSQL stores city configuration, the current experience draft and numbered publication snapshots. The draft and snapshot use JSONB to preserve challenge order and type-specific configuration. Saves include the draft revision, which the API checks alongside ownership in the update. Publication validates the complete draft and creates a snapshot in the same transaction as the revision and version increment. Future sessions can reference the composite experience/version key.

Studio’s author-only preview uses a projection that omits expected answers, tolerance and reviewer criteria. Drafts and snapshots remain behind author authorization. Cover images use optional public HTTPS URLs loaded by the browser. Gameplay, session discovery and private media uploads enter in later phases.

## Web presentation

Public and authenticated routes share the Questera wordmark, typography, palette, buttons and panel styles in the web app. Explore and Studio share a destination feature, and sign-in uses the same destination artwork beside the Clerk form on desktop. Studio keeps its editor and experience card styles local to that route.

The authenticated avatar menu opens `/profile` for account management. Questera renders the account UI using the signed-in Clerk user and session resources. Clerk handles name updates and device sign-out. The page loads Questera capabilities independently from `GET /api/v1/me`.

### Challenge engine

The Phase 3 playtest API lets the experience owner start a private run pinned to a published version. It exposes only the current challenge through the progress endpoint. Attempts use client-generated UUIDs for retries. PostgreSQL locks the run during submission and review so the attempt status and sequential progress commit together. Text matching trims whitespace and ignores case. Numeric answers use the published tolerance. Multiple-choice answers must match a published option.

Playtest commands and progress reads use HTTP. Phase 5 will use authenticated HTTP for uploads, submissions and review decisions. PostgreSQL stores the submission and review state. After a commit, session-scoped SSE notifies the Gamemaster and the affected player to refresh their authorized views. The client refreshes the session snapshot on connect and reconnect. Private evidence is retrieved separately through authorized media access. Phase 7 extends the dashboard to shared team progress.

### Scheduled solo sessions

The scheduling API pins an owner's session to a published experience version. Public discovery exposes session details and seat counts. Private registration requires a random invitation code whose digest is stored in PostgreSQL. Registration locks the session before checking capacity and writes at most one registration per account. With late entry enabled, new registrations can continue until the closing time.

Each registration can create one challenge run for its own session, even when multiple sessions use the same experience version. The API checks kickoff on first start and checks the closing time before accepting a new attempt. Saved results remain readable after closing. The session host can resolve pending manual attempts through the review API, including after closing.

## Phase 5 evidence and live review

The web app forwards same-origin upload and media requests to NestJS with a Clerk session token. NestJS authorizes the run or hosted session before reading image bytes. PostgreSQL binds each evidence object to a specific run and attempt. A run row lock serializes submissions, reviews and progression. S3 writes use unique object keys, and lifecycle expiration removes objects left behind by failed commits or replaced references. Gamemaster reference photos belong to a hosted session and a manual photo challenge in its pinned version.

The hosted dashboard reads the roster, queue and recent activity from PostgreSQL. Player and host SSE connections authorize an initial snapshot, compare committed snapshots every 2.5 seconds and send refresh signals when state changes. The browser reloads its authorized view on each signal and initial connection. Streams reconnect periodically to renew the Clerk session token. Evidence bytes are fetched separately from the authenticated media routes.
