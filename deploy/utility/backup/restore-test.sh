#!/usr/bin/env bash
set -euo pipefail

: "${POSTGRES_HOST:?}"
: "${POSTGRES_USER:?}"
: "${POSTGRES_DB:?}"
: "${POSTGRES_PASSWORD:?}"
: "${RESTIC_REPOSITORY:?}"
: "${RESTIC_PASSWORD:?}"

export PGPASSWORD="$POSTGRES_PASSWORD"
export PGCONNECT_TIMEOUT=10
umask 077
TMP=$(mktemp -d)
RESTORE_DB="utility_verify_$(date +%s)_$$"
CREATED=false
psql_args=(-X -v ON_ERROR_STOP=1 -h "$POSTGRES_HOST" -U "$POSTGRES_USER")
cleanup() {
  local status=$?
  if $CREATED && ! psql "${psql_args[@]}" -d postgres -c "DROP DATABASE \"$RESTORE_DB\";" >/dev/null; then
    status=1
  fi
  rm -rf -- "$TMP"
  if (( status != 0 )) && [[ -n "${HEALTHCHECKS_RESTORE_URL:-}" ]]; then
    curl -fsS -m 10 "${HEALTHCHECKS_RESTORE_URL%/}/fail" >/dev/null 2>&1 || true
  fi
  exit "$status"
}
trap cleanup EXIT

echo "[restore-test] restoring and verifying the latest snapshot"
restic restore latest --host kuro-server --tag utility --target "$TMP" --verify
mapfile -t dumps < <(find "$TMP" -type f -name utility.dump)
if [[ "${#dumps[@]}" -ne 1 ]]; then
  echo "[restore-test] expected one verified PostgreSQL archive" >&2
  exit 1
fi

DUMP="${dumps[0]}"
(cd "$(dirname "$DUMP")" && sha256sum -c utility.dump.sha256)
psql "${psql_args[@]}" -d postgres -c "CREATE DATABASE \"$RESTORE_DB\";"
CREATED=true
pg_restore -h "$POSTGRES_HOST" -U "$POSTGRES_USER" -d "$RESTORE_DB" --no-owner --exit-on-error "$DUMP"
psql "${psql_args[@]}" -d "$RESTORE_DB" <<'SQL'
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM schema_migrations) THEN
    RAISE EXCEPTION 'No applied database migrations in restored archive';
  END IF;
END $$;
SELECT count(*) AS resources FROM resources;
SELECT count(*) AS profiles FROM user_profiles;
SELECT count(*) AS plans FROM planner_plans;
SQL
psql "${psql_args[@]}" -d postgres -c "DROP DATABASE \"$RESTORE_DB\";"
CREATED=false
backend=other
if [[ "$RESTIC_REPOSITORY" =~ ^s3:https://[[:xdigit:]]{32}\.r2\.cloudflarestorage\.com/[^/]+(/.*)?$ ]]; then
  backend=r2
fi
psql "${psql_args[@]}" -d "$POSTGRES_DB" -v backend="$backend" >/dev/null <<'SQL'
INSERT INTO health_meta (key, value, updated_at)
VALUES ('last_restore_at', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), now()),
       ('last_restore_backend', :'backend', now())
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();
SQL
if [[ -n "${HEALTHCHECKS_RESTORE_URL:-}" ]]; then
  curl -fsS -m 10 "$HEALTHCHECKS_RESTORE_URL" >/dev/null 2>&1 || echo "[restore-test] monitoring ping failed" >&2
fi
echo "[restore-test] ok"
