# Questera deployment on a Raspberry Pi

Run manually promoted production releases from `main` and up to two disposable PR previews on the Pi. GitHub-hosted runners build the ARM64 images. The Pi pulls and runs their digests. Each preview has its own PostGIS and SeaweedFS volumes. Production uses Traefik and Cloudflare Tunnel, plus separately configured PostgreSQL and private S3-compatible storage. Run local testing independently using the [local development guide](local-development.md).

Start with one manual preview. During the setup review the Pi had 4.3 GiB of available RAM and 3.3 GB free on its SD card. Move Docker storage to an SSD before enabling two slots, then measure the workload alongside production. Keep enough space for downloads, preview media, and the production backup. [Docker storage configuration](https://docs.docker.com/engine/daemon/#daemon-data-directory)

## 1. Prepare GitHub, Clerk and GHCR

In **GitHub → Settings → Secrets and variables → Actions → Variables**, configure the following repository variables.

| Variable | Value |
| --- | --- |
| `CLERK_PREVIEW_PUBLISHABLE_KEY` | Separate Clerk development instance shared by both previews |
| `CLERK_PRODUCTION_PUBLISHABLE_KEY` | Production Clerk instance |
| `PI_PREVIEW_TRUSTED_USERS` | Space-separated GitHub logins allowed to open hosted previews |
| `PI_PREVIEW_AUTOMATION` | `false` until the manual preview and SSH setup pass |

The same-repository branch authors and anyone who can push their preview branches must be trusted to run code on the Pi. The preview build uses the exact PR head checked by CI and has read-only workflow permissions. The publisher runs from `main`, verifies the CI run against an eligible open PR targeting `main`, and publishes its ARM64 artifacts in separate `-preview-api`, `-preview-migrate` and `-preview-web` packages. Fork PRs run the regular checks. The publisher has package write access. The SSH credentials and tailnet identity are available in the deployment environments. [GitHub Actions security guidance](https://docs.github.com/en/actions/reference/security/secure-use)

After these workflows are on `main`, run **CI and container images** on `main` (a push also triggers it). Save the run ID and the `-postgis@sha256:…` reference from the run summary. During preview-only setup, the PostGIS image can publish even if the web image job fails because `CLERK_PRODUCTION_PUBLISHABLE_KEY` is unset. Production promotion requires a successful `main` run with the production key configured. For the manual preview, open or update a trusted test PR and wait for **Publish Questera preview images**. Copy its three digest references from the run summary. If publication needs a retry while the CI artifacts are available, dispatch the publisher on `main` with the successful PR CI run ID. If the source artifacts expired, rerun all CI jobs before publishing again. A preview remains eligible for automatic deployment while its publisher's release metadata is retained by GitHub.

For private packages, grant a dedicated GHCR reader account access to the relevant packages and create a classic PAT with `read:packages`. Log in under the root identity used by the deployment script. Grant access to any preview packages that appear after the initial main build. The secret Clerk keys go into the matching runtime files on the Pi. [GitHub Container Registry authentication](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry#authenticating-to-the-container-registry)

```bash
read -rsp 'GHCR pull token: ' ghcr_token
printf '%s' "$ghcr_token" | sudo -H docker login ghcr.io -u YOUR_GHCR_READER --password-stdin
unset ghcr_token
```

## 2. Install trusted deployment files on the Pi

Use Docker Compose 2.24.4 or later for the merge tags and Python 3.9 or later for the deployment script. Install from a reviewed checkout of `main`. Run these commands as an administrator with `sudo`. The deployment user receives the [restricted SSH commands](#4-connect-github-to-the-pi). Keep configuration and its parent directories writable only by administrators.

```bash
sudo install -d -m 0700 /etc/questera-deploy \
  /etc/questera-deploy/questera-preview-1 /etc/questera-deploy/questera-preview-2
sudo install -m 0644 compose.yaml deploy/compose.preview.yaml /etc/questera-deploy/
sudo install -m 0755 deploy/pi-deploy.py /usr/local/sbin/questera-pi-deploy
sudo install -m 0600 deploy/pi-config.example.json /etc/questera-deploy/config.json
sudoedit /etc/questera-deploy/config.json
```

Set `repository` to the actual GitHub owner and repository. Keep `preview_slots` at 0 for the manual rehearsal. Set `production_project` to the production Compose project name and point `production_directory` to a directory writable only by administrators. On later updates, replace the managed Compose templates and entry point from the reviewed revision and retain the config and env files.

## 3. Bring up preview slot 1 by hand

1. In the Tailscale admin console, open **Services → Advertise → Define a Service**. Add `questera-preview-1` with port `tcp:443`. The Pi needs a tag-based identity to host the service. Assign its host tag in **Machines**, grant the intended testers access to the service, and copy the full HTTPS origin.
2. Install [the preview env example](../deploy/.env.preview.example) as `/etc/questera-deploy/questera-preview-1/.env` with mode 0600. Set `DB_IMAGE` to the shared PostGIS digest and set `API_IMAGE`, `MIGRATE_IMAGE` and `WEB_IMAGE` to the three preview digests. Generate independent hex values with `openssl rand -hex 32` for `POSTGRES_PASSWORD`, `LOCAL_S3_ACCESS_KEY` and `LOCAL_S3_SECRET_KEY`.
3. Create `api.env` and `web.env` in the slot directory, with mode 0600. Use the matching preview Clerk publishable/secret keys, set `AUTH_PROVIDER=clerk` and `AUTH_ISSUER` in the API, and set `CLERK_AUTHORIZED_PARTIES` to the exact preview HTTPS origin without a trailing slash. The stack supplies the private database, storage and API addresses. [API env example](../apps/api/.env.example) · [Web env example](../apps/web/.env.local.example)
4. Run the following from an administrator shell. Only the slot's web port is published on loopback. Then configure and approve the Tailscale endpoint. [Tailscale Services](https://tailscale.com/docs/features/tailscale-services)

```bash
preview1() {
  local root=/etc/questera-deploy
  local slot=$root/questera-preview-1
  sudo -H docker compose --project-directory "$slot" -p questera-preview-1 \
    --env-file "$slot/.env" -f "$root/compose.yaml" \
    -f "$root/compose.preview.yaml" \
    --profile app --profile web "$@"
}
preview1 config --quiet
preview1 pull
preview1 up -d --no-build --wait --wait-timeout 180
preview1 ps
curl -fsS http://127.0.0.1:3101/status | grep -F 'API and database connected' >/dev/null
sudo tailscale serve --service=svc:questera-preview-1 --https=443 http://127.0.0.1:3101
```

On the phone, open the service URL, confirm `/status`, sign in, upload a photo, and verify Live updates. Rehearse removal when finished. This deletes slot 1's database and photos.

```bash
sudo tailscale serve clear svc:questera-preview-1
preview1 down --volumes
```

## 4. Connect GitHub to the Pi

1. Create GitHub environments `pi-preview` and `pi-production`. Restrict deployment branches to `main`. Use a required reviewer on production where your GitHub plan supports it. Set each environment's `PI_SSH_KEY` secret to a distinct private Ed25519 automation key with an empty passphrase and source the Pi host key directly from the Pi, for example with `sudo cat /etc/ssh/ssh_host_ed25519_key.pub`. [GitHub environments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)
2. Set repository variables `PI_SSH_HOST` (Pi's Tailscale DNS name or IPv4 address), `PI_SSH_USER` (the dedicated OpenSSH user, e.g. `questera-deploy`), and `PI_SSH_KNOWN_HOSTS` (the host followed by the host key type and base64 key). If Tailscale SSH already owns TCP 22, configure a separate OpenSSH port and set `PI_SSH_PORT` to that port. Use `[host]:port` for the host field in the known_hosts entry with a nondefault port.
3. In Tailscale, configure workload identity federation for the GitHub repository and each environment. Scope them to `repo:OWNER/REPO:environment:pi-preview` and `repo:OWNER/REPO:environment:pi-production`. Give the identity `auth_keys` write scope for `tag:questera-deploy`. Set each GitHub environment's `TS_CLIENT_ID` and `TS_AUDIENCE` variables to the corresponding federated credentials. Grant the runner tag access to the selected OpenSSH port on the Pi only. Limit access from untagged devices per your policy. The workflow uses OpenSSH with a pinned host key, so use an OpenSSH port on the Pi that is reachable over Tailscale and served by sshd. [Tailscale GitHub Action](https://tailscale.com/docs/integrations/github/github-action?tab=federated+oidc+identity)
4. Provision a dedicated OpenSSH account with a usable shell, a disabled password and no Docker group membership. Configure sshd to read an administrator-managed file for that account. For example, save this in `/etc/ssh/sshd_config.d/90-questera-deploy.conf`.

```text
Match User questera-deploy
    AuthorizedKeysFile /etc/ssh/questera-authorized-keys/%u
    AuthenticationMethods publickey
    DisableForwarding yes
    PermitTTY no
Match all
```

Create the directory as root with mode 0755 and `/etc/ssh/questera-authorized-keys/questera-deploy` with mode 0644 and root ownership. Add the two lines below with their respective public keys. Run `sudo sshd -t` before reloading sshd. The key options and exact sudo command scope the account to the workflows.

```text
restrict,command="/usr/bin/sudo -n -H /usr/local/sbin/questera-pi-deploy preview" ssh-ed25519 <preview-public-key>
restrict,command="/usr/bin/sudo -n -H /usr/local/sbin/questera-pi-deploy production" ssh-ed25519 <production-public-key>
```

Add the matching rule with `sudo visudo -f /etc/sudoers.d/questera-deploy`, using the same username as above.

```text
questera-deploy ALL=(root) NOPASSWD: /usr/local/sbin/questera-pi-deploy preview, /usr/local/sbin/questera-pi-deploy production
```

5. Configure Tailscale service host auto-approval for the slot 1 service and the Pi's host tag. Set `preview_slots` to 1 and add the slot 1 HTTPS origin as the first entry in `preview_origins`. Set `PI_PREVIEW_AUTOMATION=true` in GitHub. Run **Reconcile Questera previews** manually on `main` and verify the route and PR comment. The same workflow runs after image publication, PR closure, and twice an hour. It clears closed PR slots before selecting the oldest waiting eligible PR with a published release for its current head. A new passing commit updates its existing slot. The workflow rechecks current PR heads before advertising staged deployments.
6. After the storage move and capacity checks, repeat the manual rehearsal for `questera-preview-2` with `WEB_PORT=3102` and its own credentials and origin. Add the second Tailscale Service and its auto-approval, then set `preview_slots` to 2 and include both origins in order.

The preview lock, assignments and cleanup notices are stored in `/var/lib/questera-deploy`. Failed deployment and cleanup attempts retain their slot until a later reconciliation succeeds. Keep a slot's directory in place until reconciliation has removed its route and data. To retire a slot, lower `preview_slots` and run reconciliation. Use 0 to retire both. To pause GitHub runs, set `PI_PREVIEW_AUTOMATION=false`.

## 5. Deploy production

1. Use a 64-bit Pi OS, enable Docker at boot and keep Traefik and Cloudflare Tunnel running. Copy [the production Compose file](../deploy/compose.pi.yaml) and [its env example](../deploy/.env.example) into the production directory. Name the env file `.env` and fill in the API and web hostnames and the existing Traefik network and entrypoint. Point both Cloudflare Tunnel hostnames to that private Traefik listener. If that hop uses HTTPS, verify its origin certificate and SNI. Set the same `APP_PORT` in `.env` and `api.env`. [Production operations](deployment.md)
2. Set `production_api_origin` and `production_web_origin` in the Pi config to the exact public HTTPS origins. Create `web.env` with mode 0600 and set `APP_ENV=production`, the production Clerk keys, and `API_BASE_URL` to the public HTTPS API origin. Create `api.env` with mode 0600 using the [backend runtime settings](infrastructure.md#backend-runtime-variables). Set `APP_ENV=production`, `APP_HOST=0.0.0.0`, the production database, private storage and Clerk settings, and the exact production web origin in `CLERK_AUTHORIZED_PARTIES`. Optional Maps runtime keys follow the [Google Maps setup](setup.md#google-maps-setup). If the database needs a CA mount, put the administrator-owned API/migration mount overrides in `compose.site.yaml` in the production directory.
3. Create `migrate.env` with the production Prisma migration-role `DATABASE_URL` and TLS settings. Install a PostgreSQL client at least as new as the server and configure `pg_service.conf` with a `[questera-backup]` service and TLS verification. Put its password in the separate `pgpass` file. Set these files to mode 0600. Verify the backup role can read all Questera tables and follow the [backup and recovery procedure](backup-and-recovery.md) for off-site copies, retention, space and a restore drill.
4. In **Actions → Deploy production → Run workflow**, choose `main` and enter the run ID of a successful **CI and container images** run from `main`. The Pi pulls the matching API, web and migration images, takes and checksums a backup, applies the migration, and updates both services. It checks the public API's readiness and the web's API and database status. Verify browser sign-in, an authenticated route, private photos, Live updates, and [PWA behavior](pwa.md). If another host serves the production web hostname, plan the ingress cutover and browser verification together in a maintenance window.

The production directory's `backups/` holds the private dump, checksum and release journal, including the previous API and web image references and the last recorded migration digest. After a verified release, `release.env` records all three deployed digests. For subsequent manual Compose commands use `--env-file .env --env-file release.env -f compose.pi.yaml` with the same project name and any local `compose.site.yaml`. For a failed release, inspect the journal and assess schema compatibility before reapplying previous API and web digests. Reapply the compatible images with Compose and recheck readiness. Database restoration is a separate recovery step with its own write-reconciliation requirements.

## 6. Verify cleanup and capacity

| Test | Expected result |
| --- | --- |
| Open trusted PRs A and B | Each gets a distinct HTTPS preview and a comment with its commit SHA. |
| Open PR C | It can pass CI and waits for a slot. |
| Push another commit to A | The same slot serves the new SHA after checks pass. |
| Merge A | The route, containers and disposable volumes are removed. C takes the freed slot. |
| Close B without merging | Its preview and data are removed. |
| Reboot the Pi during cleanup | The next reconciliation finishes cleanup. Verify that production still serves traffic. |

Run `docker stats --no-stream`, `free -h`, and `docker system df` with one preview, then with both while exercising photo uploads and Live updates. Check memory, swap, disk, and production response times before relying on two slots.

For a repository-only check, run `pnpm lint`, `pnpm typecheck`, and `pnpm build` from the root. Run `docker compose config --quiet` with the env files and overlays for each environment before starting it. The [CI checks job](../.github/workflows/ci.yml) shows how to repeat the migration, PostGIS, API health, private identity and SeaweedFS checks on disposable data. Use the table above for live GitHub and Pi verification.

On 3 December 2026, lint, typecheck, the API build, and the standalone web build with the Webpack fallback passed. The Pi's execution environment blocked Turbopack's worker port. Docker Compose 2.39.1 resolved the expected preview ports and volumes and the production routing labels. A disposable PostGIS and SeaweedFS setup passed migrations, API readiness, private identity and storage checks, and the standalone web `/status` check. Simulated host commands verified slot reassignment after interrupted cleanup and that production stops before migration when backup verification fails. GitHub publication, SSH, Tailscale routing, phone sign-in and production promotion still need the live rehearsal.
