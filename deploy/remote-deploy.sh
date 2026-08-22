#!/usr/bin/env bash
# Run on the VPS after CI has the image available locally
# (either GHCR pull here, or docker load from the Actions runner).
set -euo pipefail

DEPLOY_PATH="${DEPLOY_PATH:-/var/www/kalkisenadrive-backend}"
API_IMAGE="${API_IMAGE:?API_IMAGE required}"
SKIP_GHCR_PULL="${SKIP_GHCR_PULL:-0}"

cd "$DEPLOY_PATH"

if [[ ! -f .env ]]; then
  echo "Missing ${DEPLOY_PATH}/.env — create it from .env.example before deploy." >&2
  exit 1
fi

if grep -Eq '^DATABASE_URL=.*@(localhost|127\.0\.0\.1):' .env; then
  echo "DATABASE_URL still points at localhost. Use host 'postgres' (compose service name)." >&2
  exit 1
fi

mkdir -p "$DEPLOY_PATH/uploads"
chmod 775 "$DEPLOY_PATH/uploads" || true

if [[ "$SKIP_GHCR_PULL" != "1" ]]; then
  GHCR_USER="${GHCR_USER:?GHCR_USER required}"
  GHCR_TOKEN="${GHCR_TOKEN:?GHCR_TOKEN required}"
  echo "$GHCR_TOKEN" | docker login ghcr.io -u "$GHCR_USER" --password-stdin
  export API_IMAGE
  docker compose --profile api pull api
fi

if grep -q '^API_IMAGE=' .env; then
  sed -i "s|^API_IMAGE=.*|API_IMAGE=${API_IMAGE}|" .env
else
  printf '\nAPI_IMAGE=%s\n' "$API_IMAGE" >> .env
fi

export API_IMAGE
docker compose --profile api up -d --pull never postgres redis api

MIGRATE_VOL=()
if [[ -d "$DEPLOY_PATH/prisma/migrations" ]]; then
  MIGRATE_VOL=(-v "$DEPLOY_PATH/prisma/migrations:/app/prisma/migrations")
fi

docker compose --profile api run --rm --no-deps --pull never \
  "${MIGRATE_VOL[@]}" \
  api npx prisma migrate deploy

docker compose --profile api up -d --force-recreate --pull never api

docker image prune -f
echo "Deployed ${API_IMAGE}"
docker compose --profile api ps
curl -sS -o /dev/null -w "local api %{http_code}\n" http://127.0.0.1:3014/api/v1/health || true
