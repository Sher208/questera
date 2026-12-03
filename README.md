# Questera

Questera is a no-code platform for creating and playing real-world adventures. Gamemasters draft and publish challenge lists or guided map adventures in Studio, then host scheduled solo or team hunts with live review, GPS checkpoints, hints, retry policies and optional challenges. Challenge lists also support branching routes and composite evidence. The app uses Clerk sign-in. The development health page is at `/status`.

| Directory | Purpose |
| --- | --- |
| `apps/web` | Next.js App Router |
| `apps/api` | NestJS REST API and Prisma |
| `packages/contracts` | Shared API response contracts |
| `docs` | [Master specification](docs/master-specification.md), [vision](docs/product-vision.md), [architecture](docs/architecture.md), [roadmap](docs/roadmap.md), and [setup](docs/setup.md) |

Start with [local development](docs/local-development.md) or the [WSL gameplay setup](docs/setup.md). See [infrastructure](docs/infrastructure.md) for environment variables, [deployment](docs/deployment.md) for release and rollback, and [provider migration](docs/provider-migration.md) for moving individual services.

Phase 9 begins with [PWA installation and reconnect support](docs/pwa.md). Installation uses the browser menu or Account’s install panel. Hunts require a connection; only the public reconnect page is cached for offline navigation.

Logging and Sentry account setup are documented in [observability](docs/observability.md).
