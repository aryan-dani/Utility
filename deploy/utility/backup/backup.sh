#!/usr/bin/env bash
set -euo pipefail

umask 077
STAGING=""
cleanup() {
  local status=$?
  if [[ -n "$STAGING" ]]; then rm -rf -- "$STAGING"; fi
  if (( status != 0 )) && [[ -n "${HEALTHCHECKS_BACKUP_URL:-}" ]]; then
    curl -fsS -m 10 "${HEALTHCHECKS_BACKUP_URL%/}/fail" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

: "${POSTGRES_HOST:?}"
: "${POSTGRES_USER:?}"
: "${POSTGRES_DB:?}"
: "${POSTGRES_PASSWORD:?}"
: "${RESTIC_REPOSITORY:?}"
: "${RESTIC_PASSWORD:?}"
: "${FILES_ROOT:=/data/files}"

export PGPASSWORD="$POSTGRES_PASSWORD"
export PGCONNECT_TIMEOUT=10
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
STAGING=$(mktemp -d /backup/utility.XXXXXXXX)
DUMP="$STAGING/utility.dump"

if ! restic cat config >/dev/null 2>&1; then
  echo "[backup] destination unavailable; verify credentials and initialize it explicitly" >&2
  exit 1
fi

echo "[backup] pg_dump ${STAMP}"
pg_dump -Fc -h "$POSTGRES_HOST" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f "$DUMP"
pg_restore --list "$DUMP" >/dev/null
(cd "$STAGING" && sha256sum utility.dump > utility.dump.sha256)

# The Drive mirror and conversions can be rebuilt. Private notes cannot.
INCLUDE=("$STAGING")
[[ ! -d "$FILES_ROOT/notes" ]] || INCLUDE+=("$FILES_ROOT/notes")

restic backup "${INCLUDE[@]}" --tag utility --host kuro-server
restic forget --host kuro-server --tag utility --group-by host,tags --keep-daily 14 --prune

backend=other
if [[ "$RESTIC_REPOSITORY" =~ ^s3:https://[[:xdigit:]]{32}\.r2\.cloudflarestorage\.com/[^/]+(/.*)?$ ]]; then
  backend=r2
fi
psql -X -v ON_ERROR_STOP=1 -h "$POSTGRES_HOST" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v backend="$backend" >/dev/null <<'SQL'
INSERT INTO health_meta (key, value, updated_at)
VALUES ('last_backup_at', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), now()),
       ('last_backup_backend', :'backend', now())
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();
SQL

if [[ -n "${HEALTHCHECKS_BACKUP_URL:-}" ]]; then
  curl -fsS -m 10 "$HEALTHCHECKS_BACKUP_URL" >/dev/null 2>&1 || echo "[backup] monitoring ping failed" >&2
fi

echo "[backup] done ${STAMP}"
