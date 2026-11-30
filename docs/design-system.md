# Interface design system

Questera uses one component system for both roles. Player emphasizes discovery and play; Gamemaster emphasizes authoring and running sessions. The visible workspace switch is available on desktop and mobile. It changes navigation, not permissions: all capabilities and private data remain controlled by the API.

## Language

Use **experience** for the authored story and challenges in Studio, **session** for a scheduled occurrence managed by a Gamemaster, and **hunt** for the player's adventure. Use **challenge**, **team**, **registration**, **review**, and **verified** consistently with the backend states. Player destinations remain Explore and My Hunts; Gamemaster destinations remain Overview, Studio and Sessions. Do not substitute unrelated labels for these destinations.

## Shared foundations

`apps/web/app/globals.css` owns semantic colors, radii, focus treatment, responsive navigation and shared component styles. The `@theme` block defines the default teal Player palette. The Gamemaster `data-workspace` selector overrides only accent, pressed accent and tint with violet. Shared surfaces, typography, success, warnings and errors stay consistent. Neutral surfaces, a white sidebar, dark primary actions and restrained borders establish a minimalist Questera identity. Decorative banners and promotional artwork are omitted to prioritize tasks. Fonts use the system sans-serif stack without external font requests.

Change semantic tokens before changing individual screens. Use `button`, `button-secondary`, `form-field`, `section-panel`, and `status-badge` rather than adding page-specific alternatives. Preserve 44px minimum interactive targets, visible keyboard focus, reduced-motion support, safe-area spacing and mobile bottom navigation.

`page-ui.tsx` provides PageHeading, BackLink, SectionPanel, EmptyCard and StatusBadge. `hosted-sessions.tsx` provides shared session metrics, statuses and lists. `workspace-ui.tsx` contains shared linked workspace actions. `app-shell.tsx` and `navigation.tsx` own role selection and navigation. `studio/studio.css` contains authoring-specific composition and consumes the same semantic tokens.

Discovery filters only the currently loaded public page, explicitly indicated by the result count. Registration availability remains server-derived. My Hunts prioritizes active unfinished hunts, then upcoming hunts. Play keeps the challenge list in an expandable disclosure so the current challenge and its action remain prominent. Studio uses the existing six-step flow and shared form controls.

## Configuration and architecture

No new dependencies, environment variables, API contracts or migrations are required. The public reconnect page and browser theme metadata use the neutral palette; the public offline cache version advances so installed clients can pick up the refreshed document through the existing service-worker update flow. The interface continues to use server-rendered pages and server actions; only local filtering and existing shell/editor interactions need client state. Filtering receives public card metadata and rendered cards, never private challenge configuration. Clerk account controls, server-side validation, session timing and transactional gameplay rules are unchanged.

See [UI verification](ui-verification.md) for reproducible checks and current limits.
