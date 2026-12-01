# Interface design system

Questera uses one component system for both roles. Player emphasizes discovery and play. Gamemaster emphasizes authoring and running sessions. The visible workspace switch is available on desktop and mobile. The API controls capabilities and access to private data.

## Language

Use **experience** for the authored story and challenges in Studio, **session** for a scheduled occurrence managed by a Gamemaster, and **hunt** for the player's adventure. Use **challenge**, **team**, **registration**, **review**, and **verified** consistently with the backend states. Player destinations remain Explore and My Hunts; Gamemaster destinations remain Overview, Studio and Sessions. Do not substitute unrelated labels for these destinations.

## Shared foundations

`apps/web/app/globals.css` owns semantic colors, radii, focus treatment, responsive navigation and shared component styles. Cobalt marks Player actions, coral supports feedback and the progress strip, and gold and mint support status and summary surfaces. The Gamemaster `data-workspace` selector applies violet accents and light violet surfaces. Headings use a locally bundled Latin subset of Bricolage Grotesque with system fallbacks. Body text uses the system sans-serif stack. [Bricolage Grotesque source](https://github.com/ateliertriay/bricolage)

Change semantic tokens before changing individual screens. Use `button`, `button-secondary`, `form-field`, `section-panel`, and `status-badge` rather than adding page-specific alternatives. Preserve 44px minimum interactive targets, visible keyboard focus, reduced-motion support, safe-area spacing and mobile bottom navigation.

`page-ui.tsx` provides PageHeading, BackLink, SectionPanel, EmptyCard and StatusBadge. `hosted-sessions.tsx` provides shared session metrics, statuses and lists. `workspace-ui.tsx` contains shared linked workspace actions. `app-shell.tsx` and `navigation.tsx` own role selection and navigation. `studio/studio.css` contains authoring-specific composition and consumes the same semantic tokens.

Explore and My Hunts reuse `hunt-card.tsx`. The public session ID chooses one of four original local WebP illustrations, so the same session has the same cover across views. Covers have a reserved aspect ratio, empty alternative text, and native lazy loading after the initial card. Keep route information, session details, status and actions in the text below the decorative art. The illustrated card layout draws on [Location-based Hunt UI Design](https://dribbble.com/shots/25253793-Location-based-Hunt-UI-Design).

The WebP files are in `apps/web/public/illustrations`. Built-in ImageGen used a landscape cut-paper travel poster prompt with a centered subject, subtle print grain, edge-to-edge color and no lettering or map markers. The five subjects were a mint park trail, a cobalt and lilac city street, a coral landmark arch, a gold pocket compass and a coral checkered finish flag.

Discovery filters the loaded public page and reports the matching count. The API supplies registration availability. My Hunts prioritizes active unfinished hunts, then upcoming hunts. Play keeps the challenge list in an expandable disclosure and shows verified and total challenges together. Run completion follows the API's completion state, since optional or branched routes can finish with fewer verified challenges than the authored total. The finish flag illustrates the completion state. Studio uses its six-step flow and shared form controls.

## Configuration and architecture

The redesign uses the existing dependencies, environment configuration, API contracts and schema. Browser theme metadata and the self-contained public reconnect document use cobalt. The service worker stores the reconnect document in `questera-offline-v3` and switches versions through its existing update lifecycle. Server-rendered pages and server actions handle registration and play. Client filtering receives public card metadata and rendered cards. The API enforces validation, timing and transactional gameplay rules.

See [UI verification](ui-verification.md) for reproducible checks and current limits.
