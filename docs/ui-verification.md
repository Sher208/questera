# Minimalist UI verification

Run with the development configuration described in [local development](local-development.md). No extra environment variables or packages are needed. Use the Clerk development accounts from AGENTS.md. An account with registrations is needed for My Hunts and Play; an account with authored experiences and hosted sessions is needed for populated Gamemaster views.

## Reproduce

1. Run `pnpm lint`, `pnpm typecheck`, and `pnpm build` with Node 24 and pnpm 12.23.0.
2. Run `pnpm dev`. In Chrome, check Explore at 1440, 390 and 320 CSS pixels. Confirm the role switch, search, format control, readable hunt cards and mobile bottom navigation. Check that the document has no horizontal overflow.
3. Search for an unmatched name, verify the empty state, then clear filters. Select Solo hunts and confirm only solo cards remain. Counts explicitly refer to the loaded page; filtering does not search later pages.
4. Open Join with a hunt key, submit `invalid-key`, and confirm the error message, `aria-invalid=true`, and `registration=invalid` response. This rejects the key before any registration write.
5. Open My Hunts and resume an existing hunt. Verify the current challenge stays visible with its challenge list collapsed. Expand the list using keyboard or pointer, then follow a challenge link. Check the existing status and hints remain visible.
6. Switch to Gamemaster. Verify the active role and navigation change, the metrics and Studio/Sessions actions work, and the layout fits narrow screens. Open Studio, start a new experience and select Challenges; verify step heading focus and form controls. Return without saving the empty draft.
7. On desktop, collapse and expand the sidebar. Use Tab and Enter to navigate and confirm visible focus. Check account controls and mobile navigation remain accessible.

## Observed on 30 November 2026

Chrome DevTools MCP's configured Google Chrome path was unavailable. Browser checks used the installed Chrome DevTools MCP CLI attached to the existing Chromium debugging endpoint on loopback port 9222. The existing isolated signed-in development account was reused.

Verified the minimalist Explore layout at desktop and phone widths, search empty state and clear action, Solo filtering (two of four loaded hunts), role switching, Gamemaster empty state and metrics, Studio Basics/Challenges navigation, My Hunts registration data, and an existing team run's challenge disclosure and exhausted-attempt status. Confirmed no horizontal overflow at 320px on Explore, Gamemaster, Studio and Play. Invalid hunt-key submission returned the expected accessible feedback. No draft, registration or gameplay evidence was written during these checks.

The reused account had no authored experiences or hosted sessions, so populated Studio cards, host review actions, scheduling, photo upload, GPS and two-account gameplay were not exercised in this UI pass. Their backend logic is unchanged. The existing run had exhausted attempts; answer submission was not retested. These are follow-up field checks, not claims of completed verification.

Desktop sidebar collapse/expand and keyboard navigation passed, including a visible solid focus outline on Account options. The final Explore page had no browser console errors. Workspace metadata and the public reconnect document use the neutral palette; offline update/install behavior was not repeated in this UI pass.

Final repository checks passed: `pnpm lint`, `pnpm typecheck`, `pnpm build`, and `git diff --check`. No automated tests were added, following the initial-development rules. Development servers started for this verification were stopped before the final production build.
