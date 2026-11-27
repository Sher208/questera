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

## Browse PostgreSQL with Prisma Studio

With your local PostgreSQL running, run `pnpm db:studio` from the repository root. Open `http://localhost:5555` and select a table. Studio reads `DATABASE_URL` from `apps/api/.env` through the existing Prisma configuration. Use your local database URL because Studio can edit rows. Press **Ctrl+C** to stop it.

## Local storage and checks

Start SeaweedFS and set `STORAGE_PROVIDER=s3` in `apps/api/.env`. Use `S3_ENDPOINT=http://127.0.0.1:9000`, `S3_REGION=us-east-1`, `S3_BUCKET=questera`, and `S3_FORCE_PATH_STYLE=true`. Match the endpoint port and credentials to the Compose settings in root `.env`. The example uses `questera-local` and `questera-dev-only` for the key pair. Restart the API after changing its environment.

Run the storage integration check to create the private bucket if needed and verify access. It removes its test object.

```sh
docker compose --profile storage up -d storage
pnpm prepare:workspace
pnpm --filter @questera/api build
node --env-file=apps/api/.env --test apps/api/test/storage.integration.mjs
```

### Browse local objects

To list files from the running storage container, use the built-in SeaweedFS shell:

```sh
docker compose exec -T storage weed shell -filer=localhost:8888 <<'EOF'
fs.ls /buckets/questera
EOF
```

For a graphical view, connect an S3 client such as Cyberduck to `http://127.0.0.1:9000` using HTTP, path-style addressing, and the same local credentials as the API. Open `questera`. The `evidence/` prefix appears after the first photo upload. [Cyberduck S3 connection profiles](https://docs.cyberduck.io/protocols/s3/)

Run `pnpm lint`, `pnpm typecheck`, `pnpm build`, and `node --test apps/api/test/infrastructure.test.mjs`. Run `node --test apps/api/test/identity.integration.mjs` with `QUESTERA_INFRA_TEST_DATABASE_URL` pointing to a disposable migrated database. This checks concurrent identity mapping, revocation and private photo ownership. Confirm the database extension via `docker compose exec db psql -U questera -c 'SELECT PostGIS_Version()'`. For an authenticated smoke test, sign in as a host and a separate player. Publish a photo challenge, submit a valid image as the player, review it as host, and open image URLs from an unrelated account and signed-out browser. Check that unauthorized accounts receive an error, and verify malformed images and repeated attempt IDs using the setup walkthrough.
