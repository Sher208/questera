# Infrastructure

The initial deployment uses existing Pi hardware and free-tier services where their terms and quotas allow. Check limits and plan eligibility before launch. The Pi is an always-on container host. A residential power or broadband outage can take the API offline.

| Component | Initial provider | Replacement boundary |
| --- | --- | --- |
| Web | Vercel | Next.js standalone Node image |
| API | Raspberry Pi 64-bit Linux | OCI image and ordinary HTTP |
| PostgreSQL and PostGIS | Supabase Mumbai | PostgreSQL URL, TLS, Prisma migrations and native dumps |
| Authentication | Clerk | Backend identity adapter, issuer/subject mapping, frontend sign-in integration |
| Private media | SeaweedFS on a capped Pi filesystem for QA, Cloudflare R2 for production | S3 API and stable database object keys |
| DNS and connectivity | Cloudflare DNS and Tunnel | Application hostnames and HTTPS reverse proxy |
| Routing | Existing Traefik | Standard HTTP, including stream forwarding |
| Images and CI | GHCR and GitHub Actions | OCI digests and repository commands |
| Local stack | Docker Compose with SeaweedFS | Independent containers and the same S3 protocol |
| Cache | None | Database-backed polling, no Redis dependency |
| Studio maps | Google Maps JavaScript API | Authoring map and a restricted browser key |

## Backend runtime variables

See [the API example](../apps/api/.env.example). Use independent values and services for staging and production.

| Variable | Behavior |
| --- | --- |
| `APP_ENV` | `local`, `development` (default), `staging`, or `production`. Deployed environments require TLS, Clerk and private storage. |
| `APP_HOST`, `APP_PORT` | Default `0.0.0.0`, `3001`. Use loopback for host-only development. Managed hosting must map its assigned port to `APP_PORT`. |
| `LOG_LEVEL` | `debug`, `info` (default), `warn`, `error`. Nest emits JSON. |
| `CORS_ALLOWED_ORIGINS` | Comma-separated exact HTTP(S) origins. Empty disables cross-origin browser access. The web gateway uses server-to-server requests and needs no CORS entry. |
| `DATABASE_URL` | Standard PostgreSQL URL. Runtime accepts `sslrootcert` in the URL for provider CA files. Use a separate migration URL when roles differ. |
| `DATABASE_SSL_MODE` | `verify-full` or `disable`. Runtime sets `sslmode` in the connection string. For migration CLI and PostgreSQL tools, set TLS parameters in their own URLs. |
| `DATABASE_POOL_MIN`, `DATABASE_POOL_MAX` | Defaults 0 and 5 per API replica. Budget for administration and migrations as well. |
| `AUTH_PROVIDER` | `clerk` or `disabled`. Disabled is for local health checks and leaves protected APIs closed. |
| `AUTH_ISSUER`, `AUTH_AUDIENCE` | Exact Clerk issuer with no trailing slash. Set audience only if the session token carries that audience. |
| `CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY` | API keys from the same Clerk instance. Clerk SDK uses its cached signing-key lookup. |
| `CLERK_AUTHORIZED_PARTIES`, `CLERK_JWT_KEY` | Exact frontend origins. Optional PEM public key enables offline verification and requires coordinated rotation. |
| `CLERK_WEBHOOK_SIGNING_SECRET`, `LEGACY_CLERK_ISSUER` | Optional webhook secret. Set the legacy issuer to the verified original Clerk instance when upgrading existing users. |
| `STORAGE_PROVIDER` | `s3` or `disabled`. Disabled is development-only and returns 503 for authorized photo operations. |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET` | Provider endpoint, signing region and private bucket. Omit endpoint for AWS. |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Required pair for custom endpoints. With the AWS default endpoint, omission uses the SDK credential chain, including workload IAM. |
| `S3_FORCE_PATH_STYLE` | Defaults to false. Use true for the local SeaweedFS endpoint or MinIO. |

## Frontend variables

`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and Clerk’s public sign-in and redirect settings are build-time browser configuration. `CLERK_SECRET_KEY` is server-only runtime configuration. `API_BASE_URL` is the server-only HTTP(S) origin and is read at request time. Set `APP_ENV=production` or `staging` for deployed builds and runtime. The API origin must be explicit and HTTPS in those environments. Changing backend hosts behind the API domain requires no frontend rebuild. Frontend hosting uses Node for SSR, server actions, route handlers and Clerk's Next proxy. Standalone output embeds traced workspace dependencies, and the image copies public and static assets. There are no Vercel-specific database, blob, cache, or image-loader dependencies. Keep streaming enabled at the proxy. If using Next image optimization or shared ISR after scaling out, review per-host Next cache behavior.

`GOOGLE_MAPS_BROWSER_KEY` is optional web runtime configuration. Questera delivers the restricted key to authenticated Studio and Map Adventure Play browsers. Set it in the web deployment environment, using a different key for each environment. Set `GOOGLE_MAPS_MAP_ID` to a JavaScript map ID for route pins. Coordinate entry, browser geolocation and the player stop list work with the map configuration unset. See [Google Maps setup](setup.md#google-maps-setup).

## PostgreSQL and PostGIS

The Compose and CI target is PostgreSQL 17 with PostGIS 3. Use PostgreSQL 17 for initial managed deployment where available. Qualify other versions and their PostGIS packages by running all migrations and integration tests before cutover. The GPS verifier uses PostGIS geography functions. Keep the extension schema in the runtime role’s PostgreSQL search path and grant that role schema usage.

In Supabase choose Mumbai if offered for the project and use the Connect panel. For the long-running Pi, use the direct endpoint when IPv6 works or the session pooler on port 5432 for IPv4. Copy the actual hostname and pooler user from the panel. Enable SSL enforcement and supply the provider CA where needed. Use a dedicated migration role with permission to enable PostGIS, or have the provider administrator enable it first. The runtime role needs schema usage and application table rights, without provider admin privileges. Disable public Data API exposure for the application schema or explicitly revoke access by public, anon and authenticated roles, including default grants. No code uses Supabase Auth, Storage, Realtime or Edge Functions.

## QA SeaweedFS

The QA Compose overlay runs a private HTTPS S3 endpoint and stores data on a dedicated, size-limited Pi filesystem. Use the [QA deployment steps](deployment.md#qa-on-the-raspberry-pi) to configure capacity, certificates, credentials, and the evidence lifecycle rule.

## Cloudflare R2

Create a private bucket with public development URLs disabled and issue a bucket-scoped object credential. Configure `S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com`, `S3_REGION=auto`, `S3_BUCKET` and the R2 access key pair. Use the endpoint supplied by Cloudflare for your jurisdiction. Leave CORS off on the bucket for the current backend-proxied flow. Keep the backup bucket and its credentials separate.

The AWS SDK adapter supports upload, read, delete, metadata and 60-second presigning. Current photo routes retain backend validation and authorization, and downloads retain private no-store headers. The adapter's signing operations have no public route. A future direct upload route needs a quarantine key, one-time ownership-bound upload records and server-side validation/re-encoding before evidence is attached. Photo inputs are limited to 8 MiB at the API, so multipart uploads are unnecessary.

Provider references. [Supabase connection modes](https://supabase.com/docs/guides/database/connecting-to-postgres) · [Cloudflare R2 presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/) · [Clerk webhook verification](https://clerk.com/docs/reference/backend/verify-webhook) · [Next.js output tracing](https://nextjs.org/docs/app/api-reference/config/next-config-js/output) · [SeaweedFS local setup](https://github.com/seaweedfs/seaweedfs#quick-start)
