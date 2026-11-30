# Questera — Master Product Specification and Development Instructions

## 1. Product vision

Questera is a global, no-code adventure creation and discovery platform that enables users to create, host and participate in interactive real-world experiences.

The platform will initially launch in Bengaluru, India, but must be architected to support cities worldwide without major architectural changes.

Questera combines three product concepts:

- Airbnb-inspired experience discovery and user interface.
- n8n-inspired configurable challenge and adventure creation.
- Pokémon GO-inspired real-world exploration and future augmented reality capabilities.

Treasure hunts are the initial experience category. The platform must eventually support murder mysteries, escape-room-style puzzles, historical exploration, cooperative adventures, city games and AR experiences.

Do not design the platform exclusively around treasure hunts, GPS checkpoints or photographic evidence.

## 2. Development strategy

Build the responsive web application first. It must provide an excellent experience on desktop and mobile browsers.

The initial mobile experience will use the responsive website and eventually a Progressive Web App (PWA).

Native Android development will be introduced after the web platform is functional. Future Android applications must consume the same backend APIs and reuse the existing business logic.

GPS and AR experiments can be conducted independently without blocking core product development.

Develop incrementally, one milestone at a time. Avoid implementing future capabilities before they are required.

## 3. Development environment

Use the following environment:

- WSL 2 with Ubuntu as the primary development environment.
- Bash terminal.
- VS Code with WSL integration.
- Git for version control.
- Node.js LTS.
- pnpm workspaces.
- Docker Compose for infrastructure dependencies.

Keep the repository inside the WSL Linux filesystem.

Avoid Windows-specific scripts, PowerShell, duplicated development environments and unnecessary shell automation.

Use standard package manager commands wherever possible.

## 4. Technology stack

### Frontend

- Next.js with App Router.
- TypeScript with strict type checking.
- Tailwind CSS.
- shadcn/ui as accessible UI primitives, customized to match Questera's design system.
- Lucide icons.
- TanStack Query where appropriate for client-side server state.
- Zod for runtime schema validation.

### Backend

- NestJS using a modular monolith architecture.
- REST APIs with versioned endpoints.
- PostgreSQL.
- Prisma ORM and migrations.
- Server-authoritative business logic.
- OpenAPI documentation when useful.

### Authentication

- Clerk.
- Google sign-in.
- Mandatory authentication before accessing the application.
- Server-side session verification in NestJS.

### Media storage

- S3-compatible object storage.
- Private storage for player submissions and reference evidence.
- Short-lived signed URLs or authorized media access.
- Store media metadata and references in PostgreSQL, not image binaries.

### Future technologies

- Google Maps JavaScript API.
- Browser Geolocation API.
- WebXR experimentation.
- Expo and React Native for native Android.
- Native ARCore integration.
- ARCore Cloud Anchors.
- ARCore Geospatial Anchors.
- AI-assisted evidence verification.

Do not install or configure future technologies until the relevant milestone begins.

## 5. Project structure

Use a minimal pnpm monorepo.

```text
questera/
├── apps/
│   ├── web/
│   └── api/
├── packages/
│   └── contracts/
├── docs/
│   ├── product-vision.md
│   ├── architecture.md
│   ├── roadmap.md
│   └── setup.md
├── compose.yaml
├── pnpm-workspace.yaml
├── package.json
├── .gitignore
├── AGENTS.md
└── README.md
```

Introduce additional packages only when actual code-sharing requirements justify them.

Future Android development can use `apps/mobile`.

Avoid Nx, Turborepo, microservices, Redis, Kafka and Kubernetes unless a demonstrated requirement justifies their introduction.

Run Next.js and NestJS directly in WSL during development. Initially, only infrastructure dependencies such as PostgreSQL should run inside Docker.

Use conventional development ports where available:

- Next.js: 3000
- NestJS: 3001
- PostgreSQL: 5432

## 6. Visual identity and user experience

Use Airbnb as the primary design inspiration, without copying its branding, proprietary assets or interface verbatim.

Questera should feel like a premium experience-discovery application rather than a traditional gaming dashboard.

### Design principles

- Minimal, elegant and welcoming.
- Generous whitespace.
- Photography-led experience cards.
- Clear visual hierarchy.
- Consistent spacing and typography.
- Rounded cards and controls.
- Subtle borders and shadows.
- Restrained animations.
- Accessible contrast and interaction states.
- Responsive desktop and mobile layouts.
- Mobile-first gameplay screens.
- Avoid excessive gradients, decorative illustrations, neon gaming colors and clutter.

### Initial design tokens

- Primary accent: `#C43850`
- Primary pressed: `#A92D43`
- Background: `#FFFFFF`
- Secondary surface: `#F7F7F5`
- Primary text: `#222222`
- Secondary text: `#595959`
- Typography: Inter or a comparable modern sans-serif.
- Card radius: approximately 16px.
- Consistent spacing scale based on multiples of 4px.

Treat these as initial design defaults, not immutable requirements.

Establish reusable design tokens and UI primitives before developing numerous screens.

Ensure the application has intentional loading, empty, error, disabled and success states.

Do not use the default shadcn/ui appearance without customization.

## 7. Authentication and authorization

Authentication is mandatory.

Unauthenticated users must be redirected to the sign-in experience before accessing Explore, Studio, Gameplay, invitations or other protected application functionality.

Public legal pages and authentication callback routes may remain accessible.

Use Clerk with Google sign-in.

Provide detailed setup documentation covering:

1. Creating a Clerk application.
2. Enabling Google social authentication.
3. Obtaining publishable and secret keys.
4. Configuring environment variables.
5. Integrating Clerk with Next.js.
6. Protecting frontend routes.
7. Sending authenticated requests to NestJS.
8. Verifying Clerk session tokens on the backend.
9. Configuring allowed origins and authorized parties where applicable.
10. Creating or synchronizing the corresponding internal user record.
11. Configuring production domains and OAuth credentials when deploying.

Never rely exclusively on frontend authorization.

### User roles

- Player: participates in experiences.
- Gamemaster: creates and hosts experiences.
- Administrator: moderates the platform.

Every authenticated user can participate as a Player and create experiences as a Gamemaster.

Player and Gamemaster are capabilities of the same account, not mutually exclusive account types.

Administrator privileges must be assigned and verified on the server.

Gamemasters can manage only their own experiences and sessions.

Administrators can moderate, unlist or cancel sessions according to platform rules.

## 8. Application navigation

Create the following major functional areas within one Next.js application.

### Questera Explore

- Browse available experiences and scheduled sessions.
- Filter by city, category, date and participation format.
- View experience details.
- Reserve a spot.
- Join private sessions through invitations.

### My Hunts / My Adventures

- Upcoming registrations.
- Active experiences.
- Completed experiences.
- Competition results and wins.

### Questera Studio

- Create experiences.
- Configure challenges.
- Edit drafts.
- Preview experiences.
- Publish experience versions.
- Schedule game sessions.
- Manage hosted sessions.

### Questera Play

- Read story elements and clues.
- Submit answers and evidence.
- Track challenge progress.
- Receive verification feedback.
- Unlock subsequent challenges.
- View completion results.

### Questera Live

- Monitor active sessions.
- Review submissions.
- Approve or reject evidence.
- Monitor player and team progress.
- View provisional standings.

### Competitive session standings

- Hosts see provisional standings in Live.
- Eligible players see finalized standings in their hunt results.
- Rankings use the participants, rules and outcomes of the scheduled session.

### Profile

- Account information.
- Display name.
- Participation history.
- Preferences.

Use responsive desktop navigation and mobile bottom navigation.

Keep the player-facing interface simple. Advanced creator functionality should remain within Studio and Live.

These are functional application areas, not independent services or deployments.

## 9. Global geographic architecture

Bengaluru is the initial enabled city, not a hardcoded platform limitation.

Introduce a city configuration model containing:

- ID.
- Slug.
- Display name.
- Country code.
- IANA time zone.
- Default geographic coordinates.
- Enabled status.

Initially seed Bengaluru with the `Asia/Kolkata` time zone.

Store timestamps consistently and display session times using the applicable city or session time zone.

Avoid hardcoding Bengaluru, India or IST throughout application logic.

Do not implement multi-region deployments, internationalization or global infrastructure prematurely.

## 10. Core domain model

Separate reusable experience definitions from scheduled gameplay sessions.

### Experience

A reusable adventure created by a Gamemaster.

Contains:

- Owner.
- Title.
- Description.
- Category.
- Cover image.
- City.
- Neighborhood.
- Meeting point.
- Accessibility and safety information.
- Estimated duration.
- Ordered challenge definitions.

### Experience Version

An immutable published version of an experience.

A scheduled session references a specific published version.

Editing an experience must not modify the definitions used by an existing published session.

### Game Session

A scheduled instance of an experience.

Contains:

- Published experience version.
- Host.
- Public or private visibility.
- Solo or team participation.
- Maximum participant capacity.
- Start and end times.
- Late-entry policy.
- Competition configuration.
- Session status.

A Gamemaster should be able to host the same experience multiple times without recreating its challenges.

### Additional domain entities

Introduce these incrementally:

- User.
- City.
- Experience.
- ExperienceVersion.
- ChallengeDefinition.
- GameSession.
- Registration.
- Team.
- TeamMembership.
- ChallengeProgress.
- Submission.
- VerificationDecision.
- MediaAsset.
- GameResult.

Introduce challenge dependencies, inventory and AR anchors when their corresponding capabilities are implemented.

Do not create speculative database tables solely to accommodate hypothetical future functionality.

## 11. Configurable challenge engine

The challenge engine is the central architectural foundation of Questera.

Separate the following concerns:

1. Challenge presentation: what the player sees.
2. Input: what the player submits or performs.
3. Verification: how completion is evaluated.
4. Progression: what becomes available after completion.
5. Scoring: how completion contributes to results.
6. Gameplay rules: attempts, hints, deadlines and optional requirements.

Do not tightly couple challenge input types to verification logic.

Use typed configurations with discriminated unions and runtime validation.

Use relational models for core entities and consider PostgreSQL JSONB for validated, type-specific challenge configuration.

Do not introduce an arbitrary scripting language or generalized workflow runtime.

### Initial challenge types

#### Photo challenge

The player captures or uploads photographic evidence.

Supported verification modes:

- Manual Gamemaster approval.
- Approve on valid submission.

Configuration:

- Player instructions.
- Private approval criteria.
- Optional expected answer.
- Optional reference photograph.

#### Text challenge

The player submits a text answer.

Supported verification modes:

- Automatic answer matching.
- Manual approval.
- Approve on submission.

Automatic verification configuration may include:

- Multiple accepted answers.
- Case sensitivity.
- Whitespace normalization.
- Explicit matching rules.

Accepted answers must never be exposed to players.

#### Numeric challenge

The player enters a number.

Supported verification:

- Exact match.
- Configurable tolerance.
- Manual approval.

#### Multiple-choice challenge

The player selects an answer from predefined choices.

The server evaluates correctness.

Do not expose correct-answer indicators to the player-facing API.

#### Story card

Displays narrative content, instructions or a story chapter.

The player acknowledges the content and continues.

Story cards do not require photographic or location evidence.

### Phase 8 challenge extensions

- Route choice (`CHOICE`): 2–8 authored options; the first accepted choice selects one route permanently for the run. No correct answer is configured.
- Composite evidence (`COMPOSITE`): automatic ALL, ANY or N-of-M verification across earlier individually verified challenge cards, including mixed photo and GPS evidence. Verification cascades transactionally with the evidence approval and requires no extra input.

### Future challenge types

Design extension points for, but do not implement prematurely:

- GPS proximity.
- Geographic zones.
- QR code discovery.
- Audio submissions.
- Video submissions.
- Ordering puzzles.
- Matching puzzles.
- Cipher challenges.
- Multiple-location challenges.
- Team cooperation.
- Bluetooth beacons.
- NFC markers.
- AR Cloud Anchor discovery.
- AR Geospatial Anchor discovery.
- AR image tracking.
- Virtual object collection.
- AR puzzles.

## 12. Verification engine

Support the following verification modes initially.

### Manual approval

- Submission enters a pending-review state.
- Authorized Gamemaster reviews the submission.
- Gamemaster can approve or reject it.
- Rejection may contain feedback.
- Approval automatically triggers challenge completion.

### Automatic validation

- The backend evaluates the submitted input using the configured rule.
- Correct input completes the challenge.
- Incorrect input returns appropriate feedback without exposing private answers.

### Approve on submission

- Any structurally valid and authorized submission completes the challenge.
- Validate file type, size and other relevant input constraints.
- This mode confirms submission, not the truthfulness of the evidence.

### Future verification modes

- GPS proximity validation.
- QR token validation.
- AR anchor discovery verification.
- AI-assisted image and text verification.
- Hybrid AI verification with manual fallback.
- Composite verification conditions are implemented in Phase 8 through verified evidence cards.

Validate compatibility between input types and verification modes during configuration and publication.

## 13. Challenge configuration example

```json
{
  "title": "The Forgotten Library",
  "instructions": "Find the building described in the clue and submit evidence.",
  "input": {
    "type": "PHOTO"
  },
  "verification": {
    "mode": "MANUAL",
    "criteria": "The image must clearly show the library entrance."
  },
  "rules": {
    "maxAttempts": null,
    "optional": false
  },
  "reward": {
    "points": 100
  },
  "progression": {
    "type": "NEXT_CHALLENGE"
  }
}
```

Treat this as a conceptual representation. Implement the exact schema based on the requirements of each milestone.

Private verification configuration must be separated from player-visible information.

## 14. Progression engine

Sequential progression is implemented. Phase 8 also supports open exploration, optional cards, dependency unlocking and branching route choices. See [architecture](architecture.md#phase-8-advanced-progression) for the exact implemented policy.

Example:

```text
Story introduction
        ↓
Photo challenge
        ↓
Manual approval
        ↓
Text riddle
        ↓
Automatic validation
        ↓
Numeric challenge
        ↓
Final story card
        ↓
Experience completed
```

Progression must be independent of the verification mechanism.

An approved photo, correct answer or future GPS verification should all communicate completion to the same progression service.

Suggested challenge progress states:

- LOCKED
- AVAILABLE
- PENDING_REVIEW
- COMPLETED

Rejected or incorrect submissions should be recorded separately from overall challenge progress so the player can retry when permitted.

All progression must be server-authoritative, transactional and idempotent.

Repeated requests or concurrent approvals must not unlock challenges multiple times or award duplicate points.

Phase 8 implements open exploration, optional challenges, dependency-based unlocking, branching storylines, parallel available challenges and composite ALL, ANY and N_OF_M conditions. Conditions reference earlier cards; publication checks every possible route (at most 256). Players can finish once required cards are verified and no review is pending, leaving optional cards unfinished. Completed and excluded cards never accept a new submission.

Future progression capabilities:

- General outcome conditions beyond route choices.
- Inventory-based requirements.
- Multiple endings.

Eventually, introduce a visual workflow editor inspired by n8n. Initially, use a reorderable challenge list.

## 15. Gamemaster experience creation

Implement a simple multi-step wizard.

1. Basic information and cover image.
2. Experience category and location.
3. Story introduction.
4. Add and reorder challenges.
5. Configure input and verification for each challenge.
6. Configure gameplay rules.
7. Preview the player experience.
8. Publish an immutable experience version.
9. Schedule a game session.

The challenge editor should dynamically display the fields appropriate to the selected input and verification mode.

Advanced configuration should remain collapsed or hidden until needed.

The Gamemaster should not need programming knowledge.

Drafts should persist so the creator can leave and resume editing.

Validate the experience before publication.

## 16. Session registration and competition

Support scheduled sessions.

### Public sessions

- Appear in authenticated discovery.
- Show city, meeting point, schedule, available seats and participation format.

### Private sessions

- Require a valid invitation link or code.
- Do not appear in public discovery.
- Authentication remains mandatory.
- Hosts can replace the join key while registration is open. Existing registrations stay active.

### Registration

- One registration per user per session.
- Each player consumes one seat.
- Enforce capacity transactionally.
- Enforce registration, kickoff and closing boundaries on the backend.
- Support configurable late entry.

### Teams

Introduce team functionality after solo gameplay is working.

- Create teams.
- Invite teammates.
- Lock existing team rosters at kickoff.
- If late entry is allowed, support new eligible teams and lock them when they start.
- Team members share progress.
- Any authorized team member can complete an available team challenge.

### Competition

Initially support basic completion and fastest-finish results.

Introduce configurable competition modes later:

- First to finish.
- Highest score.
- Time-limited scoring.
- Completion only.
- Accuracy-based scoring.
- Cooperative gameplay.

Record submission, verification and completion timestamps on the server.

Manual approval waiting time creates competition fairness concerns. Keep sufficient timestamps to support a future adjustment policy. Do not silently invent or enforce a timing policy without documenting the decision.

Expose provisional standings during play and finalize results after the session and its configured review period close.

The handling of pending submissions at session closing must be defined explicitly before competitive sessions are released.

Phase 7 implements completion-only and fastest-finish sessions. Every approved challenge earns one point in fastest-finish standings. Completed entries rank by server verification time measured from scheduled kickoff, including time spent in manual review. Incomplete entries rank by points and share rank when tied. The host configures a review period of zero to 1,440 minutes after play closes, with 60 minutes as the default. Pending submissions remain reviewable until that cutoff. Unresolved submissions earn no points after the cutoff and remain in the session history.

## 17. Photo capture and media uploads

The mobile web experience must support photo submission.

Initially use standard browser capabilities such as a file input with a rear-camera capture hint.

Do not assume that browser camera capture prevents uploading existing photographs.

Provide:

- Image preview.
- Retake or replace.
- Upload progress.
- Retry behaviour.
- Submission confirmation.
- Pending verification state.
- Rejection feedback.
- Clear error handling.

Store evidence in private object storage.

Implement:

- Authentication and authorization before upload.
- File size limits.
- Content type and actual file validation.
- Server-side asset ownership verification.
- Authorized access for Gamemasters.
- Short-lived signed URLs where applicable.
- Media metadata in PostgreSQL.
- A documented retention and deletion policy.

Avoid exposing evidence publicly.

Provide a step-by-step object storage setup guide, including bucket creation, access policies, restricted credentials, CORS where needed and environment configuration.

Do not introduce multiple storage providers or complex upload infrastructure without a requirement.

## 18. Gamemaster live review

Create a responsive live session dashboard.

Features:

- Registered players and teams.
- Current challenge progress.
- Pending submission count.
- Chronological review queue.
- Submitted evidence preview.
- Private approval criteria.
- Reference photograph.
- Approve action.
- Reject action with feedback.
- Session activity and results.

Approval should automatically unlock the next eligible challenge through the progression engine.

At kickoff, load the session roster, each participant's current challenge and completion count, and the pending review queue. Include each team's shared progress when team play is available.

Record finalized photo submissions in PostgreSQL after validating the private upload. After the transaction commits, send an SSE update to the authorized Gamemaster dashboard so the submission appears in the review queue and session activity log. Retrieve the photo separately through authorized private media access.

Send approval and rejection actions through authenticated HTTP requests. After the decision commits, notify the affected player or team over SSE and refresh the Gamemaster's view. Approval advances progress. Rejection keeps the current challenge active and shows the reviewer's feedback.

Scope streams to the session and viewer's permissions. Load a fresh authorized snapshot when connecting or reconnecting so missed events cannot leave either view stale.

Ensure the interface clearly communicates when a player is waiting for review.

## 19. GPS and Google Maps extension

Introduce GPS as an additional configurable challenge type after the initial photo and answer-based gameplay works.

The Gamemaster should be able to:

- Select a location using Google Maps.
- Optionally use their current browser location.
- Configure discovery radius.
- Configure required location accuracy.
- Preview the challenge.

The player should be able to:

- Read the clue.
- Grant location permission.
- Physically explore the area.
- Submit fresh location evidence.
- Receive automatic verification when the configured conditions are satisfied.

The backend must validate:

- Challenge eligibility.
- Session status.
- Location freshness.
- Accuracy.
- Distance from the configured target.
- Submission rate.

Do not expose hidden checkpoint coordinates to players.

Do not assume that browser location evidence is tamper-proof.

Avoid retaining raw location history unless explicitly required.

Provide detailed Google Cloud setup instructions covering:

- Project creation.
- Billing configuration and budget alerts.
- Maps JavaScript API activation.
- Restricted browser API keys.
- HTTP referrer restrictions.
- Local development configuration.
- Production domain configuration.

Do not enable Android Maps SDK until native Android development begins.

Browser geolocation requires a secure context. Provide a practical HTTPS-based mobile development and field-testing setup.

Conduct real GPS accuracy experiments using a Pixel 8 in Bengaluru before selecting production discovery thresholds.

## 20. Future AR and native Android

Native Android will be introduced after the web platform is functional.

Evaluate Expo and React Native with native ARCore integration.

Evaluate Unity separately if advanced 3D gameplay requires it.

Future AR challenge configurations may include:

- Anchor type.
- Verified anchor reference.
- Virtual object or asset.
- Player instructions.
- Interaction requirements.
- Device capability requirements.
- Anchor verification status.
- Anchor expiration or availability information.

Gamemasters must eventually be able to physically place virtual objects at real-world locations.

Explore:

- ARCore Cloud Anchors.
- ARCore Geospatial Anchors.
- WebXR.
- Image tracking.
- Virtual objects and floating clues.
- Persistent AR experiences.

Verified anchors are mandatory before publishing AR challenges.

Advertise device requirements before registration.

Do not assume all web or Android devices support every AR capability.

Keep AR experimentation isolated from the core platform until feasibility is validated.

Do not add Unity, ARCore dependencies or Android build tooling during initial web development.

## 21. Security and correctness

Implement appropriate security from the beginning.

- Server-side authentication and authorization.
- Ownership checks for experiences and sessions.
- Validate every external input.
- Protect private invitations.
- Never return future clues or private answers.
- Never expose hidden coordinates.
- Never expose secret keys to clients.
- Use private media access.
- Prevent duplicate registrations and progression.
- Enforce session timing on the backend.
- Use transactions for capacity, progression and result recording.
- Apply appropriate rate limits.
- Avoid logging tokens, private answers and sensitive submissions.
- Keep credentials out of source control.
- Use database migrations rather than manual schema modifications.

Future AI verification must be treated as fallible and configurable, not inherently authoritative.

## 22. Development roadmap

### Phase 0 — Development foundation

- Verify WSL development prerequisites.
- Configure pnpm workspace.
- Scaffold Next.js.
- Scaffold NestJS.
- Configure PostgreSQL through Docker Compose.
- Configure Prisma and database connectivity.
- Implement a backend health endpoint.
- Build a minimal frontend page that consumes the backend health endpoint.
- Configure environment variable examples.
- Establish root lint, typecheck and build commands.
- Create concise setup documentation.

Acceptance criteria:

- PostgreSQL runs successfully.
- NestJS connects to PostgreSQL.
- Health endpoint confirms application and database connectivity.
- Next.js successfully communicates with NestJS.
- Application source code runs directly inside WSL.
- Linting, type checking and builds succeed.

### Phase 1 — Authentication and visual foundation

- Create the Airbnb-inspired design system.
- Configure responsive layouts.
- Integrate Clerk and Google sign-in.
- Enforce mandatory authentication.
- Implement internal user profiles and server-side roles.
- Implement authenticated application navigation.

Acceptance criteria:

- Users cannot access protected content without signing in.
- Google authentication works.
- NestJS verifies authenticated requests.
- Desktop and mobile layouts are polished and responsive.

### Phase 2 — Experience creation

- Implement city configuration.
- Implement experience drafts.
- Build the Gamemaster creation wizard.
- Implement ordered challenge definitions.
- Implement dynamic challenge configuration.
- Implement immutable publication and preview.

### Phase 3 — Challenge engine

- Implement photo, text, numeric, multiple-choice and story challenges.
- Implement manual, automatic and approve-on-submission verification.
- Implement sequential progression.
- Protect private challenge configuration.
- Implement transactional and idempotent completion.

### Phase 4 — Scheduled sessions and player gameplay

- Implement public and private sessions.
- Implement registration and capacity.
- Implement kickoff and closing rules.
- Implement mobile-first gameplay.
- Implement persistent player progress.
- Implement basic completion results.

### Phase 5 — Media and live verification

- Configure object storage.
- Implement photo capture and upload.
- Implement review queue.
- Implement approval and rejection.
- Implement SSE for the Gamemaster dashboard and player submission status, including snapshot refresh on reconnect.
- Complete the first real-world playable experience.

### Phase 6 — GPS extension

- Configure Google Maps.
- Conduct browser geolocation experiments.
- Implement GPS challenge creation.
- Implement proximity verification.
- Conduct physical field testing.
- Support experiences containing both GPS and conventional challenges.

### Phase 7 — Competition and multiplayer

- Implement team invitations.
- Implement shared progression and show each team’s progress and pending submissions on the Gamemaster dashboard.
- Implement competition policies.
- Implement points and standings for each competitive session.
- Implement administrative moderation.

### Phase 8 — Advanced challenge engine

- Configurable hints: implemented as up to five ordered reveals shared by the run, without scoring penalties.
- Retry policies: implemented as per-challenge attempt limits and waits after unsuccessful attempts, enforced by the backend.
- Optional challenges and open exploration: implemented with an available-challenge picker and explicit early finish after required work.
- Composite verification: implemented as automatic ALL/ANY/N-of-M checks over earlier verified evidence, cascading within the evidence transaction.
- Dependency-based progression: implemented with earlier-card conditions and publication reachability validation.
- Branching storylines: implemented with shared permanent route choices, nested branch exclusion and route-aware merges.
- Multimedia uses existing private photo evidence in composites. Inventory and new audio/video inputs remain future extensions until a concrete authored experience requires them.

Phase 8 implementation is complete. Local API/database and browser verification procedures are recorded in [setup](setup.md#phase-8-advanced-progression).

### Phase 9 — Web release and PWA

- Configure installable PWA functionality.
- Polish desktop and mobile interfaces.
- Conduct Bengaluru field testing.
- Measure performance.
- Review security.
- Deploy web, API, PostgreSQL and media storage.
- Establish appropriate production monitoring.

Phase 9 is in progress. Its first increment implements the installable manifest, home-screen icons, Account installation controls, public reconnect fallback and web response hardening. Gameplay remains connected, with no private offline cache or queued submissions. See [PWA verification and remaining release gates](pwa.md). Physical field checks, representative performance and broader security review, deployment and monitoring are not complete.

### Phase 10 — Automated testing

Introduce comprehensive automated unit, integration and end-to-end tests.

Prioritize:

- Authentication.
- Authorization.
- Challenge configuration.
- Submission verification.
- Concurrent registrations.
- Team progression.
- Duplicate approvals.
- Session timing.
- Competition results.
- Hidden challenge information.
- Media security.

### Phase 11 — Native Android and AR

- Scaffold the native Android application.
- Reuse existing backend APIs.
- Integrate authentication.
- Implement native device capabilities.
- Conduct ARCore experiments.
- Implement verified AR placement tools.
- Introduce AR challenge types.
- Support mixed GPS, photo, puzzle and AR experiences.

Native AR experimentation may happen independently before this phase if explicitly requested.

## 23. First playable experience

Use the following experience to validate the platform. See the [Cubbon Park host notes](hidden-secrets-of-bengaluru.md) for the challenge copy and review criteria.

Title: The Hidden Secrets of Bengaluru.

Challenge sequence:

1. Story card introducing a fictional mystery.
2. Photo challenge requiring the player to locate a landmark and submit evidence for manual approval.
3. Text riddle with automatic answer matching.
4. Numeric challenge with automatic validation.
5. Multiple-choice challenge.
6. Final photo challenge configured to approve on submission.
7. Completion screen.

A Gamemaster should create the experience using Studio, publish it and schedule a session.

A second authenticated user should join using a mobile browser, complete the challenges and receive results.

The Gamemaster should be able to review photographic evidence from the Live dashboard.

No GPS, native Android or AR is required to complete this initial experience.

## 24. Testing policy during initial development

Do not write automated test cases during initial implementation unless explicitly requested.

Do not introduce Jest, Playwright, Cypress, snapshot testing or elaborate test infrastructure prematurely.

Automated testing will be handled in a dedicated milestone.

However, every implementation milestone must include:

- Linting.
- Type checking.
- Build verification.
- Manual functionality verification.
- Relevant API and database checks.
- Known limitations.
- Clear instructions for reproducing verification.

Do not claim functionality was verified if the required credentials, devices or services were unavailable.

Deferring automated tests does not mean deferring security, validation or transactional correctness.

## 25. AI development instructions

Follow these instructions throughout development:

- Implement only the requested phase.
- Do not implement the entire roadmap in one execution.
- Prefer conventional framework patterns.
- Avoid unnecessary abstraction.
- Avoid speculative infrastructure.
- Keep the repository minimal and maintainable.
- Avoid duplicated scripts and redundant documentation.
- Do not generate placeholder functionality presented as complete.
- Do not invent provider credentials.
- Consult current official documentation before configuring third-party SDKs.
- Check dependency compatibility before installation.
- Use mutually compatible stable versions.
- Commit the package manager lockfile.
- Explain significant architectural decisions.
- Document environment configuration accurately.
- Report unresolved blockers.
- Do not proceed to another phase without explicit instruction.

Create a root `AGENTS.md` containing these persistent development rules.

Maintain the product vision, architecture decisions, roadmap and setup documentation under `docs/`.

Keep documentation synchronized with the actual implementation.

## 26. Initial execution request

Start with Phase 0 only.

First:

1. Inspect the current directory and development environment.
2. Identify installed and missing prerequisites.
3. Present a concise implementation plan.
4. Establish the project documentation and `AGENTS.md`.
5. Scaffold the minimal pnpm monorepo.
6. Configure Next.js, NestJS, PostgreSQL and Prisma.
7. Implement and verify frontend-to-backend-to-database connectivity.
8. Run lint, typecheck and build commands.
9. Document exact commands required to start and stop the application.

Do not implement authentication, experience creation, challenge functionality, maps, media uploads, GPS, Android or AR in Phase 0.

Do not write automated test cases.

At completion, provide:

- Implemented functionality.
- Project structure.
- Commands to run the application.
- Verification results.
- Architectural decisions.
- Known limitations or blockers.
- Any actions I must perform manually.
- Recommended next milestone.

Stop after Phase 0 is complete.
