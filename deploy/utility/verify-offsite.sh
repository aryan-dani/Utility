#!/usr/bin/env bash
set -euo pipefail

root=$(cd -- "$(dirname -- "$0")" && pwd)
backup_env=/srv/utility/backup.env
if [[ ! -r "$backup_env" || "$(stat -c %a -- "$backup_env")" != 600 ]]; then
  echo "Create /srv/utility/backup.env on Kuro with mode 600 before running this check." >&2
  exit 1
fi
if (( $# > 1 )) || [[ -n "${1:-}" && "$1" != --initialize ]]; then
  echo "Usage: bash verify-offsite.sh [--initialize]" >&2
  exit 1
fi

compose=(docker compose --project-name utility --env-file /srv/utility/.env -f "$root/compose.yml")
"${compose[@]}" build backup
run=("${compose[@]}" run --rm --no-deps backup)
"${run[@]}" bash -euc '
  [[ ${RESTIC_REPOSITORY:-} =~ ^s3:https://[[:xdigit:]]{32}\.r2\.cloudflarestorage\.com/[^/]+(/.*)?$ ]] || {
    echo "RESTIC_REPOSITORY must use the Cloudflare R2 S3 endpoint." >&2
    exit 1
  }
  : "${RESTIC_PASSWORD:?}" "${AWS_ACCESS_KEY_ID:?}" "${AWS_SECRET_ACCESS_KEY:?}"
  if [[ "$1" == --initialize ]]; then restic init; fi
  restic cat config >/dev/null
' verify "${1:-}"
"${run[@]}" /app/backup.sh
"${run[@]}" /app/restore-test.sh
