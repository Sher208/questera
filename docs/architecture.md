# Architecture

Next.js renders the Phase 0 status page on request and fetches the versioned NestJS REST endpoint over loopback. A shared Zod contract defines the health response. The API checks PostgreSQL with a Prisma raw query and returns 503 when the query fails. Builds require neither a database nor an API process.

Run both application processes in WSL. Compose manages PostgreSQL with a persistent local volume. Prisma owns future schema migrations. Phase 0 has no domain tables.

As the product grows, NestJS remains a modular monolith and owns authentication, authorization, validation, timing, progression and scoring. Experiences are reusable definitions. Scheduled sessions pin immutable published versions. Represent city configuration and IANA time zones as data. Separate challenge presentation, input, verification, progression and scoring. Store evidence privately in object storage and keep metadata in PostgreSQL.
