# Logging and monitoring

Questera uses `@questera/observability` for application logs and exception reporting. The package defines a small provider interface, severity filtering, safe metadata and SDK payload sanitization. The API retains JSON stdout logs (including in Sentry mode). Browser console forwarding, session replay, profiling and application metric export are disabled. This is diagnostic telemetry, not an audit ledger.

## Create your Sentry account

1. Open https://sentry.io/signup/, create your account and a Questera organization, and choose the EU data region.
2. Select the Developer free plan rather than paid usage. Check https://sentry.io/pricing/ for current limits. No paid GitHub integration is required.
3. Create a Next.js project named `questera-web` and a NestJS project named `questera-api`. Copy their DSNs from project SDK settings. A DSN is a public ingestion identifier, not an upload token.
4. Create an organization source-map upload token using Sentry's source-map setup instructions. Store it only in private Vercel/GitHub build secrets as `SENTRY_AUTH_TOKEN`; never put it in a public variable, Docker build argument or commit.
5. Configure the variables below in local private env files or QA hosting settings. Start in `staging`. Server and browser reporting for the web app use the same web project DSN.
6. Enable email alerts for new production issues. In Monitors, create one GET uptime monitor for the public API `/api/v1/health/ready`, at five-minute intervals, alerting after three consecutive failures. Localhost cannot be checked by Sentry's external monitor. Avoid additional paid monitors.
7. After QA verification, configure production explicitly and review ingestion usage after the first week.

Official setup: [Next.js](https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/), [NestJS](https://docs.sentry.io/platforms/javascript/guides/nestjs/), [source maps](https://docs.sentry.io/platforms/javascript/guides/node/sourcemaps/uploading/cli/).

## Configuration

Both servers accept `OBSERVABILITY_PROVIDER=console|sentry` (default `console`), `LOG_LEVEL=debug|info|warn|error` (default `info`), `OBSERVABILITY_TRACE_SAMPLE_RATE` (0–1, default 0.1), `APP_ENV`, `SENTRY_DSN` and `SENTRY_RELEASE` (Git revision). Sentry mode requires a valid HTTPS DSN; console mode needs no Sentry account. Web server settings apply to Next's Node/Edge instrumentation.

Browser build settings are `NEXT_PUBLIC_OBSERVABILITY_PROVIDER`, `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_OBSERVABILITY_TRACE_SAMPLE_RATE`, `NEXT_PUBLIC_APP_ENV` and `NEXT_PUBLIC_SENTRY_RELEASE`. Set them consistently with the web server. These public settings require a rebuild, including when disabling browser reporting. No public variable may contain the upload token. Docker web builds expose corresponding build arguments.

Set `SENTRY_ORG`, `SENTRY_PROJECT` and `SENTRY_AUTH_TOKEN` in Vercel build settings for web source-map upload. Build contracts and observability first: `pnpm --filter @questera/observability build && pnpm --filter @questera/contracts build && pnpm build` from `apps/web`. Set both release variables to the source revision. Uploaded maps are removed after upload.

GitHub uses repository variables `SENTRY_ORG`, `SENTRY_API_PROJECT` and `SENTRY_WEB_PROJECT`, plus the secret `SENTRY_AUTH_TOKEN`. Only trusted main pushes pass the token into Docker through a BuildKit secret. API images inject debug IDs, upload matching maps, then remove maps before assembling runtime layers. If credentials are absent, uploads are explicitly skipped; the application still builds, but source-map delivery is unverified. Direct API builds can run `node scripts/api-sourcemaps.mjs` after build and before packaging. Do not run this on artifacts that are already deployed.

Run the ESM API with `node --import ./apps/api/dist/instrument.js apps/api/dist/main.js`; Docker and CI use this command. Preloading is necessary for dependency tracing. Ordinary `nest start --watch` can serve local console development; use the built/preloaded command to validate Sentry instrumentation.

## Data policy and provider replacement

Application messages must be fixed diagnostic text, never user input or raw exception messages. Metadata uses an allowlist: service, environment, release, requestId, route template, method, status, durationMs, operation and outcome. Never pass raw URLs, answers, clues, coordinates, JWTs, headers, evidence or media URLs in these fields. API requests receive an `X-Request-ID`; validated UUID-shaped incoming IDs propagate through the web gateway. Requests do not share mutable global context.

Export hooks remove request/user/context/breadcrumb data, retain only trace identity, replace exception messages, remove frame locals/source snippets, and strip span descriptions/attributes. This deliberately trades detailed SQL and arbitrary error text for gameplay privacy. Inspect Sentry payloads before enabling any new SDK integrations. Health request traces/completion logs are excluded; database readiness failures produce warnings. Expected 4xx responses do not create API Issues; unexpected 5xx failures do.

To change providers, implement `Observability`, bind it in each app adapter and replace the framework initialization/trace-header hooks there. Business code imports the facade, never Sentry. Console fallback needs no collector or extra service. Automatic framework instrumentation is provider-specific and is not interchangeable by DSN alone. Disable server reporting with `OBSERVABILITY_PROVIDER=console`; disable and rebuild browser reporting separately. Telemetry delivery is best effort and must not gate business transactions.

## Reproduce verification

- Use Node 24 and pnpm 12.23.0. Run `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm build`.
- Start the built API on a separate port with a local development database and `AUTH_PROVIDER=disabled` if testing anonymous routes. Check liveness/readiness and that `/api/v1/me` returns 401. Send distinct `X-Request-ID` UUIDs in concurrent requests and inspect response IDs and JSON logs. Check unmatched paths log `unmatched`, not the supplied path/query.
- With real QA DSNs, temporarily set sampling to 1, exercise a normal web-to-API request, and inspect a connected trace, operational logs, release/environment and request correlation. Restore 0.1 afterward.
- Trigger temporary controlled browser, Next server and API errors locally; confirm readable code locations and a single API issue per exception. Remove triggers before committing. Inspect all payloads for private data, including SQL, request bodies, URLs and breadcrumbs.
- Temporarily block Sentry egress; verify API and UI remain usable. Verify sign-in, a protected request, private photo upload/download and SSE in the local development Clerk instance using the account rules in AGENTS.md.
- Source-map delivery, email delivery and external uptime checks require real Sentry configuration and a public QA deployment. Do not mark them verified until observed.

## Implementation verification — 2026-12-01

Lint, TypeScript checks, production builds and the existing `apps/api/test/infrastructure.test.mjs` check passed during integration. No new automated tests were added. Manual probes against the built local API on port 3101 returned 200 for liveness/readiness (PostgreSQL query), 401 for `/api/v1/me` and 404 for an unknown private-looking path. Concurrent requests preserved distinct supplied UUIDs; logs used `unmatched` and omitted the supplied path/query. Direct sanitizer checks removed sentinel private values while retaining stack locations/trace identity; a throwing telemetry sink did not interrupt the caller.

HTTP probes against the built web app on port 3100 returned 200 for `/status` and `/sign-in`, redirected `/` to `/explore` and unauthenticated `/explore` to sign-in, and returned request IDs. These were HTTP smoke checks, not signed-in browser verification. Chrome MCP could not launch because its configured `/opt/google/chrome/chrome` executable is absent (Chromium exists elsewhere). Signed-in UI, photo/SSE flows, live Sentry events, connected traces, actual SDK payload inspection, source-map delivery, email and external uptime remain unverified. No Sentry credentials were configured; no external monitor or paid service was created.
