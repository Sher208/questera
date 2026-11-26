# Architecture

Next.js renders the development status page at `/status` on request and fetches the versioned NestJS REST endpoint over loopback. A shared Zod contract defines the health response. The API checks PostgreSQL with a Prisma raw query and returns 503 when the query fails. Builds require neither a database nor an API process.

Run both application processes in WSL. Compose manages PostgreSQL with a persistent local volume. Prisma owns schema migrations. The first migration adds the internal user table.

Clerk handles identity and Google OAuth. The Next.js proxy redirects signed-out requests to the Clerk sign-in route. The authenticated layout also checks the session before rendering the shell. The Profile server component forwards the Clerk session token as a bearer token to `GET /api/v1/me`. NestJS independently verifies the session and requires a configured Clerk issuer and an allowed frontend origin. The API listens on loopback and Next.js calls it server-side, so this flow needs no browser CORS policy.

The first successful profile request provisions a PostgreSQL user keyed by the verified Clerk subject. A unique index and database upsert make repeated and concurrent requests converge on one internal ID. The initial display name comes from Clerk. Every member has Player and Gamemaster capabilities. Administrator privileges come from the server-owned database role, which defaults to `MEMBER`.

As the product grows, NestJS remains a modular monolith and owns application authorization, validation, timing, progression and scoring. Experiences are reusable definitions. Scheduled sessions pin immutable published versions. Represent city configuration and IANA time zones as data. Separate challenge presentation, input, verification, progression and scoring. Store evidence privately in object storage and keep metadata in PostgreSQL.
