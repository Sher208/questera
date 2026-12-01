# Deployment

Production release is operator initiated. CI publishes API and migration OCI images to GHCR on main after checks and emits digest references. It never deploys to the Pi. Keep the source revision, image digests and infrastructure settings together in the release record.

## Vercel

Set the project root to `apps/web`, allow source files outside the root and use Node 24. Install with the repository lockfile and build contracts before Next.js (build command from the app directory is `pnpm --filter @questera/observability build && pnpm --filter @questera/contracts build && pnpm build`). Configure the web variables in [infrastructure](infrastructure.md). Use the production Clerk instance for the production branch and a separate instance or restricted previews for testing. Add `app.<domain>` to the Vercel project and follow its DNS verification instructions. Disable automatic assignment of custom production domains in Vercel before connecting a production branch. Stage the release and promote it explicitly after verifying sign-in, status, API-backed pages and SSE. [Vercel manual promotion](https://vercel.com/docs/deployments/promoting-a-deployment)

The existing photo gateway uploads through a Next route handler. Verify the platform's function payload limit before launch. Some Vercel configurations cap request bodies at 4.5 MB. Vercel now documents a 20 MiB request option for qualifying Node functions. Verify the intended plan and runtime with a representative upload. Users can resize files when the lower limit applies. [Vercel request size update](https://vercel.com/changelog/vercel-functions-now-support-request-bodies-up-to-20mib)

## Raspberry Pi

1. Use a 64-bit OS (`uname -m` should say `aarch64`) and Docker Engine with an up-to-date Compose v2. Enable Docker at boot with `sudo systemctl enable docker`. Keep the existing Traefik and Cloudflare Tunnel services enabled across reboots.
2. Copy `deploy/compose.pi.yaml`, `deploy/pi-release.sh` and `deploy/.env.example` to a private deployment directory. Rename its example to `.env`. Create `api.env` there with backend variables for production and mode 0600. Set the same `APP_PORT` in both files. Keep any custom CA available to the container via a read-only mount.
3. Use the existing Traefik network and tunnel-facing entrypoint. Route the Cloudflare Tunnel public hostname `api.<domain>` to that private Traefik listener. If the hop uses HTTPS, configure origin certificate verification and SNI. The provided labels apply a shared burst and rate limit for the API router. Tune for aggregate traffic from Vercel; treat client IP forwarding as untrusted unless every forwarding hop is configured and verified. Keep management interfaces and Docker sockets private; publish no API, DB or cache port on the Pi.
4. Sign into GHCR with pull-only access if the images are private. Take a backup and apply the matching migration image once from a trusted DB-reachable host with the migration-specific env file. For example, run `docker run --rm --env-file migrate.env ghcr.io/<owner>/<repo>-migrate@sha256:<digest>`. Mount the provider CA if required. Use its TLS URL and the verified original `LEGACY_CLERK_ISSUER` in the API runtime settings before users sign in.
5. Run `./pi-release.sh ghcr.io/<owner>/<repo>-api@sha256:<digest>` from the deployment directory. It pulls and waits for container liveness. Check public HTTPS liveness and readiness, sign-in, a protected route, a private photo, and live refresh. Keep Authorization forwarding intact, disable buffering for SSE, and allow upstream response timing beyond the 20-second SSE cycle.

## QA on the Raspberry Pi

QA runs SeaweedFS on the Pi using existing disk space. Use a separate Supabase database and Clerk application. Configure Vercel for the QA web origin and Cloudflare Tunnel for the QA API hostname using the steps above. Route only the API through the tunnel. The QA Compose overlay adds a private network for the API and SeaweedFS, with no published storage ports.

### Prepare the deployment directory and capacity

Create a private directory on the Pi, copy `compose.pi.yaml` and `compose.qa.yaml` from `deploy/`, and copy `deploy/.env.qa.example` to `.env` in that directory. Fill in the QA API image, hostname, existing Traefik network and entrypoint. Generate two separate values for `QA_STORAGE_ACCESS_KEY` and `QA_STORAGE_SECRET_KEY` with `openssl rand -hex 32`. The example selects the QA Compose project and unique Traefik names. Protect `.env` and `api.env` with mode 0600.

Use a dedicated, size-limited filesystem for SeaweedFS. For a fresh Pi deployment with at least 2 GiB to spare, these commands create a 2 GiB filesystem in a new image file. Use fresh paths and stop if the first check finds an existing image.

```sh
sudo test ! -e /var/lib/questera-qa-storage.img &&
  sudo fallocate -l 2G /var/lib/questera-qa-storage.img &&
  sudo mkfs.ext4 -F /var/lib/questera-qa-storage.img
sudo mkdir -p /mnt/questera-qa-storage
sudo mount -o loop /var/lib/questera-qa-storage.img /mnt/questera-qa-storage
mountpoint -q /mnt/questera-qa-storage &&
  sudo mkdir -p /mnt/questera-qa-storage/seaweedfs
df -h /mnt/questera-qa-storage/seaweedfs
```

To mount it at boot, add `/var/lib/questera-qa-storage.img /mnt/questera-qa-storage ext4 loop,nofail 0 0` to `/etc/fstab`. Verify the mount before starting QA and after a reboot. If Docker starts before the mount is available, start the QA stack again once the filesystem is mounted. Create the `seaweedfs` child directory only after the filesystem is mounted. Compose disables automatic creation of that bind source, so a missing mount cannot silently fall back to a directory created on the Pi's root filesystem. Use `QA_STORAGE_DATA_DIR` to select the corresponding child directory on an existing capped filesystem.

### Configure private TLS and start QA

From the QA deployment directory, create a CA and a server certificate for the Docker hostname `qa-storage`. Run these commands once for new certificates. Retain the CA private key outside the deployment directory for certificate renewal.

```sh
umask 077
mkdir -p qa-storage-certs
cat > qa-storage-ca.cnf <<'CONF'
[req]
prompt = no
distinguished_name = name
x509_extensions = ca
[name]
CN = Questera QA Storage CA
[ca]
basicConstraints = critical,CA:TRUE
keyUsage = critical,keyCertSign,cRLSign
subjectKeyIdentifier = hash
CONF
openssl req -config qa-storage-ca.cnf -x509 -newkey rsa:3072 -nodes -days 1825 \
  -keyout qa-storage-ca.key -out qa-storage-certs/ca.crt
openssl req -new -newkey rsa:2048 -nodes \
  -keyout qa-storage-certs/server.key -out qa-storage.csr \
  -subj "/CN=qa-storage"
printf '%s\n' 'subjectAltName=DNS:qa-storage' 'extendedKeyUsage=serverAuth' > qa-storage.ext
openssl x509 -req -in qa-storage.csr -CA qa-storage-certs/ca.crt \
  -CAkey qa-storage-ca.key -CAcreateserial -days 365 \
  -extfile qa-storage.ext -out qa-storage-certs/server.crt
chmod 644 qa-storage-certs/ca.crt qa-storage-certs/server.crt
openssl verify -CAfile qa-storage-certs/ca.crt -verify_hostname qa-storage qa-storage-certs/server.crt
```

Create `api.env` with the QA database and Clerk settings using [the API example](../apps/api/.env.example). Set `APP_HOST=0.0.0.0`, the same `APP_PORT` as `.env`, and the exact QA web origin in `CLERK_AUTHORIZED_PARTIES`. The overlay supplies `APP_ENV=staging`, the private S3 settings, and the CA trust path. If PostgreSQL requires a custom CA, mount it separately and set the CA path in the runtime and migration database URLs. Apply the matching migration image to the QA database before the API starts.

Check `docker compose config --quiet` from the deployment directory. Run `docker compose up -d --wait` to start SeaweedFS and the API. The QA `.env` selects both Compose files. For a private GHCR image, sign in with pull-only access. To update QA, set `API_IMAGE` to the new image digest in `.env`, apply matching migrations, and run the same Compose command. Check `docker compose ps`, then check `/api/v1/health/live` and `/api/v1/health/ready` on the QA API hostname. [SeaweedFS 4.55 TLS settings](https://github.com/seaweedfs/seaweedfs/blob/4.55/weed/command/mini.go)

### Set retention and verify private photos

Apply the 30-day expiration for `evidence/` before uploading QA photos. The following command uses the API container's existing S3 client dependency and its private storage settings. It sets and reads back the policy on the dedicated QA bucket.

```sh
docker compose exec -T -w /workspace/apps/api api node --input-type=module <<'JS'
import { S3Client, PutBucketLifecycleConfigurationCommand, GetBucketLifecycleConfigurationCommand } from '@aws-sdk/client-s3';

const client = new S3Client({
  endpoint: process.env.S3_ENDPOINT,
  region: process.env.S3_REGION,
  forcePathStyle: true,
  requestChecksumCalculation: 'WHEN_REQUIRED',
  responseChecksumValidation: 'WHEN_REQUIRED',
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY_ID,
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
  },
});
const Bucket = process.env.S3_BUCKET;
try {
  await client.send(new PutBucketLifecycleConfigurationCommand({
    Bucket,
    LifecycleConfiguration: {
      Rules: [{ ID: 'expire-evidence', Status: 'Enabled', Filter: { Prefix: 'evidence/' }, Expiration: { Days: 30 } }],
    },
  }));
  const { Rules } = await client.send(new GetBucketLifecycleConfigurationCommand({ Bucket }));
  console.log(JSON.stringify(Rules, null, 2));
} finally {
  client.destroy();
}
JS
```

Verify that the enabled rule shows prefix `evidence/` and expiration `30`. This check confirms configuration and actual expiry needs a follow-up with expired objects. Run the [photo walkthrough](setup.md#phase-5-walkthrough) using separate QA player and host accounts. Restart `qa-storage` and confirm the host can still open the submission. Monitor the capped filesystem with `df -h /mnt/questera-qa-storage/seaweedfs`. If storage fills, uploads can fail until space is reclaimed. [SeaweedFS lifecycle rules](https://github.com/seaweedfs/seaweedfs/wiki/S3-Lifecycle)

## Operations and rollback

Include the [PWA release checks](pwa.md) when promoting the web app: serve the manifest, icons, worker and reconnect page on the same HTTPS origin, preserve their response headers, and exclude authenticated pages, `/game/*`, `/api/*` and SSE from any CDN cache-everything rule. Do not substitute the reconnect page for failed API or submission responses at the ingress. A new worker waits until controlled app tabs close, so changing the web deployment does not force an active hunt to reload. Bump its offline cache version when changing the reconnect document.

Compose uses restart-unless-stopped, an init process, graceful Nest shutdown and rotated JSON logs. Docker health signals liveness, while readiness checks a PostgreSQL query. Docker does not automatically restart a running unhealthy container. Use a monitor outside the residential network to alert on repeated API readiness and frontend failures. Investigate outages using `docker compose -f compose.pi.yaml logs --tail=200 api`, the tunnel status, and database connection limits. Do not use readiness failures alone to trigger restart loops. The pool reconnects for subsequent requests; storage attempts are bounded and business mutations use their existing transaction and idempotency rules.

Restore the previous compatible image with the same release command and its digest. Test readiness and protected flows again. Review schema compatibility before application rollback. The first identity migration preserves legacy values, but users created by the new app may lack a legacy value and revocation requires the new API. For the first release, take a pre-migration backup and keep a maintenance window until smoke tests pass. After accepting writes, prefer rolling forward or reconcile those writes before restoring. The Pi has a single power, network and host failure domain.

Configure Sentry projects, private build upload tokens and public browser settings using [observability](observability.md). The free monitor should check public API readiness from outside the Pi network. No monitor is created by application startup.
