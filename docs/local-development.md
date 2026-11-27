# Local development

Use Node 24.11+, pnpm 12.23.0 and Docker Compose v2. Copy the examples as described below. The default database password and SeaweedFS credentials are for loopback development only. Use a URL-safe database password with the local container app profile.

```sh
cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.local.example apps/web/.env.local
pnpm install --frozen-lockfile
docker compose up -d --build --wait db
pnpm --filter @questera/api exec prisma migrate deploy
pnpm dev
```

Open `http://localhost:3000/status`, and check `http://127.0.0.1:3001/api/v1/health/live` and `/api/v1/health/ready`. To enable login, copy your Clerk development instance keys and issuer into the app files and set `AUTH_PROVIDER=clerk`. See [setup](setup.md) for detailed gameplay walkthroughs. For host-run API storage, start `docker compose --profile storage up -d storage` and set the API S3 variables to the loopback SeaweedFS endpoint and the root Compose credentials.

To use containerized apps, set `LOCAL_API_ENV_FILE=./apps/api/.env` and `LOCAL_WEB_ENV_FILE=./apps/web/.env.local` in root `.env`. Copy the web publishable key to root `.env` for the web image build. Then run `docker compose --profile app --profile web up -d --build`. The `app` profile starts the API, waits for the one-shot migration, and brings up SeaweedFS. The `web` profile is optional and uses the Compose API hostname. Both services bind host ports to loopback. A PostgreSQL 17 volume created by the previous Compose file uses the same data directory and volume name. Back it up before changing the image.

Create the private local `questera` bucket with an S3 client or by running the integration test once with the following configuration. It bootstraps the bucket and removes its test object.

```sh
docker compose --profile storage up -d storage
DATABASE_URL=postgresql://localhost/questera AUTH_PROVIDER=disabled \
STORAGE_PROVIDER=s3 S3_ENDPOINT=http://127.0.0.1:9000 S3_REGION=us-east-1 \
S3_BUCKET=questera S3_ACCESS_KEY_ID=questera-local S3_SECRET_ACCESS_KEY=questera-dev-only \
S3_FORCE_PATH_STYLE=true node --test apps/api/test/storage.integration.mjs
```

Run `pnpm lint`, `pnpm typecheck`, `pnpm build`, and `node --test apps/api/test/infrastructure.test.mjs`. Run `node --test apps/api/test/identity.integration.mjs` with `QUESTERA_INFRA_TEST_DATABASE_URL` pointing to a disposable migrated database. This checks concurrent identity mapping, revocation and private photo ownership. Confirm the database extension via `docker compose exec db psql -U questera -c 'SELECT PostGIS_Version()'`. For an authenticated smoke test, sign in as a host and a separate player. Publish a photo challenge, submit a valid image as the player, review it as host, and open image URLs from an unrelated account and signed-out browser. Check that unauthorized accounts receive an error, and verify malformed images and repeated attempt IDs using the setup walkthrough.
