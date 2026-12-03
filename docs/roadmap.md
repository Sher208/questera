# Roadmap

| Phase | Deliverable |
| --- | --- |
| 0 | WSL workspace, Next.js, NestJS, PostgreSQL, Prisma, and end-to-end health |
| 1 | Clerk and Google sign-in, internal users, design system, responsive authenticated navigation |
| 2 | Cities, experience drafts, authoring wizard, preview, immutable publication |
| 3 | Five initial challenge types, verification, private configuration, sequential progression |
| 4 | Scheduled public/private sessions, registration, capacity, mobile solo play, completion |
| 5 | Private photo uploads, SSE for live review and player status, first real-world playable experience |
| 6 | Maps, browser geolocation, GPS verification, Pixel 8 field testing |
| 7 | Teams, live team progress, competition policies, per-session rankings and moderation |
| 8 | Implemented: hints, retries, optional challenges, open exploration, dependencies, branching and composite evidence |
| 9 | In progress: PWA installation and reconnect support; field testing, production deployment and monitoring remain |
| 10 | Comprehensive automated verification |
| 11 | Native Android and AR |

Phases 0–2 are implemented. Studio supports Bengaluru drafts, ordered challenge authoring, player preview and immutable publication. Phase 3 adds challenge execution, verification and player progression. Play and Live enter the navigation with their session workflows in Phases 4 and 5.

See the [master specification](master-specification.md) for acceptance criteria and feature requirements.

Phase 3 is implemented. The owner-only playtest API supports story acknowledgements, text and numeric answers, multiple choice, manual decisions and transactional progression. Photo submissions use the Phase 5 media workflow.

Phase 4 includes the scheduling API, public discovery and registration in Explore, and the My Hunts and Play flows for registered players. Hosts can schedule from Studio as of Phase 7.

Phase 5 adds private S3 photo evidence, a host-only Live dashboard, manual decisions and SSE for player and host updates. The [Cubbon Park hunt](hidden-secrets-of-bengaluru.md) is ready to author in Studio. S3 configuration and the two-account field walkthrough remain pending.

Phase 6 adds GPS checkpoints to Studio and scheduled solo play. Checkpoints can coexist with other challenge types and use the same published snapshots and progression. Live Google Maps verification and the Pixel 8 field walkthrough in Bengaluru remain pending. See [setup and field verification](setup.md#phase-6-gps-checkpoints).

Phase 7 adds team invitations, shared runs, Live progress and review, fastest-finish standings, and administrator moderation. Captains can share a team code or send in-app requests when creating a team or adding teammates. Invitees respond in My Hunts. In Studio, hosts schedule and share sessions directly from the published experience card. They choose solo or team play, completion only or fastest finish, and a review period. See [Phase 7 setup and verification](setup.md#phase-7-teams-and-competition).

Phase 8 is implemented. Studio supports ordered hints, retry limits, optional challenges, sequential/open/dependency progression, route choices and composite evidence verification. ALL, ANY and N-of-M conditions operate on verified challenges and the selected route. NestJS commits evidence, route selection, composite completions and progress under the same run lock. Players choose among available challenges and may finish once required challenges are verified and no review is pending. Optional challenges earn points; unchosen branches do not. Existing photo evidence supplies multimedia inputs; inventory and audio/video inputs remain future extensions until an experience requires them. See [Phase 8 setup and verification](setup.md#phase-8-advanced-progression).

Phase 9 is in progress. PWA installation uses a web manifest, regular and maskable icons, an Account install panel and a production service worker with a public reconnect page. Gameplay remains online and private responses never enter the worker cache. See [PWA setup and verification](pwa.md). Field validation, representative performance measurement, the broader security review, production deployment and monitoring remain outstanding. Earlier real-storage and Bengaluru field checks are still release requirements.

## Map adventures

1. **Guided trail and field pilot.** Studio supports an ordered route with multiple challenges per stop. Play reveals pins as required work is verified. For the private pilot, author *The Missing Seed Ledger* as a three-stop Lalbagh hunt. Open with a riddle near the Glass House, follow with a puzzle and host-reviewed photo near the Bandstand, and resolve the case with a deduction near the lake. Walk the public paths before choosing exact pins and arrival notes. [Karnataka Tourism Bengaluru guide](https://karnatakatourism.org/wp-content/uploads/2024/09/SYA-Theme-Brochure-1.pdf)
2. **Forks and optional stops.** Use the pilot to identify confusing navigation and progress cues. Let Gamemasters reveal several destinations at once, allow players to choose their visit order, and support routes that rejoin.
3. **Murder mysteries.** Add evidence collection, witness interviews, a case journal and a final accusation. Stops carry the interactions for each scene.
4. **Camera-based AR.** Add an optional camera interaction at a revealed stop and provide an equivalent clue for players who decline access. Consider fully virtual hunts as a separate future format.

Follow [map adventure verification](setup.md#map-adventure-verification) before wider rollout.

## Gamemaster workspace

Player and Gamemaster navigation now use separate workspaces on the same account. Gamemaster Overview shows upcoming and active hunts and sessions with an open review period. Each hosted session has Setup, Review, Roster and Activity views, with Results for ranked hunts. Setup brings timing, sharing and reference photos together. Player check-in and host announcements are future host tools.

## Infrastructure rollout

The repository contains portable API and web images and PostgreSQL/PostGIS and S3 integration checks. Pi deployment covers operator-initiated releases from `main` and up to two disposable PR preview slots. GitHub and Tailscale setup, production provider configuration, the first live release, preview capacity testing and an off-site recovery drill remain. See the [Pi deployment runbook](pi-deployment-runbook.md) and [backup and recovery](backup-and-recovery.md).

## Interface refresh

Player and Gamemaster share semantic design tokens and reusable controls, with cobalt and violet role accents and an always-visible workspace switch. Explore and My Hunts share illustrated cards. Play presents a progress strip and illustrated finish screen alongside expandable challenge navigation. Studio and Sessions use lighter violet surfaces. [Design system](design-system.md) · [UI verification](ui-verification.md)

Sentry integration adds structured logging, error reporting and sampled traces through provider adapters. Live ingestion, source-map delivery, uptime and email verification remain operator acceptance steps until real project configuration is supplied; see [observability](observability.md).
