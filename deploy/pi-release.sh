#!/usr/bin/env bash
set -euo pipefail
if [[ $# != 1 || ! $1 =~ ^ghcr\.io/[a-z0-9._/-]+@sha256:[a-f0-9]{64}$ ]]; then
  echo 'Usage: pi-release.sh ghcr.io/owner/image@sha256:<digest>' >&2
  exit 2
fi
export API_IMAGE="$1"
compose=(docker compose --env-file .env -f compose.pi.yaml)
"${compose[@]}" pull api
"${compose[@]}" up -d --wait --wait-timeout 60 api
echo 'Container live. Verify public /api/v1/health/ready before ending the release.'
