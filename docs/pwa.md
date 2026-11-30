# PWA installation and reconnect support

Phase 9’s first story adds an installable web app and a public fallback for failed full-page navigations. It introduces no packages, credentials, API changes or database migrations. The broader Phase 9 release remains in progress.

## Behavior

- The manifest at `/manifest.webmanifest` opens `/my-hunts` in standalone display mode. Signed-out visitors follow the existing Clerk sign-in flow. Regular 192/512 PNGs, a maskable 512 PNG, an Apple touch icon and the existing compass motif identify the app.
- Open **Account options → Manage account** for installation. Chromium browsers show **Install Questera** when they provide an installation event. The root provider retains that event when navigating to Account. Other browsers show browser-menu instructions, including Safari’s **Share → Add to Home Screen**. An installed standalone window shows its installed state.
- Production registers `/sw.js`; development does not. Only `/offline.html` enters the worker’s Cache Storage. It contains public wording and inline styles, with no application scripts or external assets.
- Same-origin GET document navigations use the network and fall back to that document only on a fetch failure. HTTP errors pass through. Fetch/RSC requests, actions, submissions, GPS, media and SSE use the existing connected flows. The fallback’s **Try again** requests the current path again; challenge-selection query parameters may reset. **Go to My Hunts** opens the saved registration list after connectivity returns.
- Only server-confirmed progress persists. Unsent form contents are not saved by the PWA. A player whose connection drops while submitting must check the refreshed hunt before resubmitting. The worker never replays submissions.
- Updates wait for existing controlled tabs to close. No `skipWaiting` or automatic reload interrupts play. Bump `CACHE_NAME`’s version in `public/sw.js` when updating `offline.html`; activation deletes only older `questera-offline-*` caches. The worker script bypasses HTTP caching and registration requests bypass the script cache.

## Reproduce locally

Use the existing Clerk **development** instance and the migrated local PostgreSQL/PostGIS database. Follow [local setup](local-development.md) first. Run these checks from the repository root:

```sh
pnpm lint
pnpm typecheck
pnpm build
```

On hosts where Turbopack cannot bind its worker port, the existing fallback is `pnpm --filter @questera/api build` and `pnpm --filter @questera/web build --webpack` after `pnpm prepare:workspace`. If child-process restrictions also affect the TypeScript CLI, run the build from a normal local terminal.

Run the API from `apps/api` with `node --env-file=.env dist/main.js`. Serve the actual standalone web output from the repository root:

```sh
mkdir -p apps/web/.next/standalone/apps/web/.next
cp -R apps/web/public apps/web/.next/standalone/apps/web/
cp -R apps/web/.next/static apps/web/.next/standalone/apps/web/.next/
cd apps/web
HOSTNAME=127.0.0.1 PORT=3000 node --env-file=.env .next/standalone/apps/web/server.js
```

Use the existing `.env.local` instead of `.env` in the last command if that is where your web variables live. Keep the API and web terminals open. Use `http://localhost:3000` in Chrome; loopback is a secure context. A phone needs an HTTPS staging deployment rather than an HTTP LAN address. The container image already copies these public/static directories.

1. In a fresh browser context, open `/my-hunts`. Sign in using the local development account and check that the page loads. Open DevTools **Application → Manifest**: confirm no installability errors, the start URL, stable `/` ID, standalone mode and valid icon sizes. Confirm the maskable artwork stays inside its safe area. In **Service workers**, wait for `/sw.js` to activate and control the page.
2. Start at Explore, then navigate to Account using the account menu. Confirm **Install Questera** is available if Chromium has issued its prompt. Click and accept it; launch the installed app and confirm My Hunts and the standalone Account message. Dismiss installation in a fresh context and confirm the button is consumed and browser-menu guidance remains. Browsers without a prompt must show guidance without a dead install button.
3. In **Application → Cache Storage**, verify that `questera-offline-v1` contains only `/offline.html`. Visit Profile, Studio, My Hunts and an authorized Play page, then inspect again: there must be no private documents, responses, photos or clue data. Check `/sw.js` has `Cache-Control: no-cache, no-store, must-revalidate` and a JavaScript content type. Check the general hardening headers and reconnect-page CSP.
4. With the worker controlling the page, enable **Network → Offline**, then reload an authorized Play page (or My Hunts). If the local browser’s network emulation does not affect loopback, stop only the local web process instead. Confirm the reconnect page appears at the requested URL. Test it at 320, 390 and 1440 CSS pixels and with keyboard navigation. There must be no previous hunt content. From a separate already-open app tab, fetch an uncached `/game/*` path and send a disposable POST while offline: these must fail, rather than return fallback HTML or enter a queue. The reconnect document itself blocks fetches with its CSP, so use the app tab for this check. Bring the network online or restart the standalone server, select **Try again**, and confirm the real page returns. Verify live updates reconnect through the existing SSE flow.
5. Sign out and reload a protected path; confirm it still requires sign-in. Sign in with the second test account in an isolated context and confirm it cannot see the first account’s hunt. Inspect Cache Storage after sign-out as well; only the public document should remain. An online missing page or API error must retain its real status and never become the reconnect document.
6. To verify the update lifecycle locally, create an obsolete `questera-offline-*` cache and an unrelated cache, then temporarily change the cache version in the **served standalone copy** of `public/sw.js` and call the registration’s `update()`. Verify a new worker waits while existing controlled windows remain open. Close those windows, reopen the app and confirm the new cache is active, the obsolete Questera caches are removed and the unrelated cache remains. Restore the served worker from the repository source, repeat the update/close/reopen cycle, and remove the unrelated verification cache. Unregistering and re-registering an identical script can reuse its active worker and is not a reliable activation check.

No new automated tests are part of this initial-development story. Record the actual verification results and any skipped provider or device checks in the PR.

## Local verification — 30 November 2026

The implementation pass used Node 24.22.3, pnpm 12.23.0, Chromium 139 through Chrome DevTools CLI, the actual standalone production web output, the existing Clerk development instance and the real local PostgreSQL/PostGIS database. No identity or gameplay API was stubbed.

- `pnpm lint` and `pnpm typecheck` passed. The API’s Nest build passed. The web production build passed with `node node_modules/next/dist/bin/next build --webpack` from `apps/web` in a normal process outside the restricted sandbox. Default `pnpm build` hit this host’s Turbopack worker-port restriction; the sandbox also prevented the webpack child TypeScript CLI from returning its configuration. These are recorded environment limitations, not passing default-build results.
- The API readiness endpoint reported the database up; Prisma reported all 12 migrations applied. This story changes no API or database behavior.
- Both authorized Clerk test accounts signed in in separate contexts. My Hunts and Account loaded. The second account received a 404 for the first account’s private run. The signed-out context initially redirected a protected My Hunts request to sign-in.
- Chromium reported zero manifest and installability errors. The manifest’s ID, start URL, scope and standalone display were parsed correctly. All four PNG icons decoded at their declared sizes; the maskable artwork was visually inspected. The real browser install event was retained across navigation to Account and exposed the button. A simulated dismissal called the prompt once, consumed the button and restored browser-menu guidance. A simulated rejection showed the installation error and removed the consumed button; a simulated `appinstalled` event switched the panel to installed state. These simulations do not verify native OS installation.
- The worker activated and controlled the app. Cache Storage contained only the public reconnect document before and after protected navigation and recovery. Its worker headers and reconnect-page CSP matched the configured policies.
- Stopping the local standalone server made a private Play URL render only the public fallback. Unique uncached GET and POST requests from an already-open app failed with `ERR_CONNECTION_REFUSED`, without fallback HTML. After restarting, **Try again** recovered through Clerk’s session refresh to the authorized app. The reconnect page fit 320, 390 and 1440 pixels without horizontal overflow; Tab focused **Try again** and its screenshot was visually inspected.
- A temporary version in the served worker copy waited while an old controlled tab was open. Closing that tab activated the new worker, removed the obsolete Questera caches and preserved an unrelated cache. The original worker was restored through the same lifecycle and temporary caches were removed.

Native OS installation/launch was not verified: this Chromium version lacks the newer `PWA.install`/`PWA.launch` automation commands. Physical Pixel 8 and iOS installation, GPS/Maps field checks, real private-storage evidence and live SSE recovery remain release checks. The local loopback network emulator did not enforce offline mode, so the outage check stopped the local web process instead.

## Remaining Phase 9 release gates

| Gate | Evidence required |
| --- | --- |
| Device and field validation | Install on Pixel 8 using HTTPS, exercise real GPS and Maps in Bengaluru, cover connectivity loss, photo evidence and a two-account host/player walkthrough. Verify iOS home-screen installation separately. |
| Real storage | Complete the QA private-photo walkthrough, authorization checks, retention verification and storage restart check in [deployment](deployment.md). |
| Performance | Measure production-build Explore, My Hunts, Play and Live on representative mobile hardware/network and record LCP, CLS and INP or a clearly labeled lab interaction substitute. Record SSE load and API/database latency at the intended session size. |
| Security review | Review provider configuration, production authorization and private media, ingress/cache behavior, TLS, rate limits, web headers, dependency advisories and session timing invariants. Verify Clerk and Maps compatibility before expanding the document CSP. |
| Deployment and recovery | Apply migrations to the intended environment, deploy web/API/database/storage, complete smoke checks and record image digests, rollback and an off-site restore drill. |
| Monitoring | Provision an external monitor for frontend and API readiness, deliver a test alert, and verify log access, storage capacity, backup freshness and incident ownership. The repository does not provision a monitoring account. |

See [Next.js PWA guidance](https://nextjs.org/docs/app/guides/progressive-web-apps) and [MDN’s worker lifecycle documentation](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers) for the platform behavior used here.
