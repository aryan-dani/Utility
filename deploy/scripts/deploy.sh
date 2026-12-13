#!/usr/bin/env bash
# CI-gated deploy: fetch main, verify GitHub checks, build, migrate, up, health-gate.
set -euo pipefail
umask 077

APP_DIR="${APP_DIR:-/srv/utility/app}"
STATE_DIR="${STATE_DIR:-/srv/utility/state}"
COMPOSE_FILE="${COMPOSE_FILE:-$APP_DIR/deploy/utility/compose.yml}"
ENV_FILE="${ENV_FILE:-/srv/utility/.env}"
REPO_SLUG="${REPO_SLUG:-aryan-dani/Utility}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:18100/health/core}"

mkdir -p "$STATE_DIR"
cd "$APP_DIR"

exec 9>"$STATE_DIR/deploy.lock"
if ! flock -n 9; then
  exit 0
fi

# Ensure repo exists
if [[ ! -d .git ]]; then
  echo "No git checkout at $APP_DIR — clone first:"
  echo "  git clone https://github.com/${REPO_SLUG}.git $APP_DIR"
  exit 1
fi

git fetch origin main --quiet
TARGET=$(git rev-parse origin/main)
CURRENT=$(cat "$STATE_DIR/deployed" 2>/dev/null || echo "")
FAILED_SHA=$(cat "$STATE_DIR/failed" 2>/dev/null || echo "")
BLOCKED_SHA=$(cat "$STATE_DIR/blocked" 2>/dev/null || echo "")

if [[ "$TARGET" == "$CURRENT" || "$TARGET" == "$FAILED_SHA" || "$TARGET" == "$BLOCKED_SHA" ]]; then
  exit 0
fi

echo "[deploy] candidate sha=$TARGET (current ${CURRENT:-none})"

# Verify GitHub CI checks BEFORE checking out or executing code from $TARGET.
CHECKS_JSON=$(curl -fsS --max-time 15 \
  -H "Accept: application/vnd.github+json" \
  "https://api.github.com/repos/${REPO_SLUG}/actions/workflows/ci.yml/runs?head_sha=${TARGET}&branch=main&event=push&per_page=10" || echo "")

if [[ -z "$CHECKS_JSON" ]]; then
  echo "[deploy] could not fetch the CI workflow; abort"
  exit 1
fi

CI_VERDICT=$(python3 -c '
import json, sys
payload = json.load(sys.stdin)
runs = [r for r in payload.get("workflow_runs", []) if r.get("head_sha") == sys.argv[1]
        and r.get("head_branch") == "main" and r.get("event") == "push"]
run = max(runs, key=lambda r: r["id"], default={})
if run.get("status") != "completed":
    print("pending")
else:
    print("ok" if run.get("conclusion") == "success" else "failed")
' "$TARGET" <<< "$CHECKS_JSON")

if [[ "$CI_VERDICT" == "failed" ]]; then
  echo "[deploy] CI failed for $TARGET; skip"
  exit 0
fi
if [[ "$CI_VERDICT" != "ok" ]]; then
  echo "[deploy] CI not green yet ($CI_VERDICT); skip"
  exit 0
fi

# Move working tree only after CI has verified $TARGET.
git checkout -q main 2>/dev/null || git checkout -q -B main "$TARGET"
git reset -q --hard "$TARGET"

# shellcheck disable=SC1090
set -a
source "$ENV_FILE"
set +a

export UTILITY_TAG="$TARGET"
export COMPOSE_PROJECT_NAME=utility

TMP_DUMP=""
cleanup_tmp() {
  if [[ -n "$TMP_DUMP" && -f "$TMP_DUMP" ]]; then
    rm -f "$TMP_DUMP"
  fi
}
trap cleanup_tmp EXIT

# Existing installations require a readable pre-deploy archive.
if [[ -n "$CURRENT" ]]; then
  STAMP=$(date -u +%Y%m%dT%H%M%SZ)
  TMP_DUMP="$STATE_DIR/.pre-deploy-${STAMP}.dump.tmp"
  if docker compose -f "$COMPOSE_FILE" exec -T postgres \
    pg_dump -Fc -U utility utility > "$TMP_DUMP" &&
    docker compose -f "$COMPOSE_FILE" exec -T postgres pg_restore --list < "$TMP_DUMP" >/dev/null; then
    mv "$TMP_DUMP" "$STATE_DIR/pre-deploy-${STAMP}.dump"
    TMP_DUMP=""
    ls -1t "$STATE_DIR"/pre-deploy-*.dump 2>/dev/null | tail -n +6 | xargs -r rm -f || true
  else
    echo "[deploy] pre-deploy backup failed; services and schema were left intact" >&2
    exit 1
  fi
fi

PREV="$CURRENT"
echo "$TARGET" > "$STATE_DIR/deploying"

ok=0
if docker compose -f "$COMPOSE_FILE" build api worker scheduler gotenberg backup &&
   docker compose -f "$COMPOSE_FILE" --profile migrate run --rm migrate &&
   docker compose -f "$COMPOSE_FILE" up -d --wait --wait-timeout 90 postgres api worker scheduler files gotenberg backup; then
  for i in $(seq 1 15); do
    if curl -fsS --max-time 3 "$HEALTH_URL" >/dev/null 2>&1; then
      ok=1
      break
    fi
    sleep 2
  done
fi

if [[ "$ok" -ne 1 ]]; then
  echo "[deploy] release failed; previous deployed version: ${PREV:-none}" >&2
  echo "$TARGET" > "$STATE_DIR/failed"
  rm -f "$STATE_DIR/deploying"
  if [[ -n "$PREV" ]]; then
    git reset -q --hard "$PREV"
    UTILITY_TAG="$PREV" docker compose -f "$COMPOSE_FILE" up -d --no-build --wait --wait-timeout 90 api worker scheduler files gotenberg backup
    curl -fsS --max-time 4 http://127.0.0.1:18100/health >/dev/null
  fi
  exit 1
fi

rm -f "$STATE_DIR/failed" "$STATE_DIR/blocked" "$STATE_DIR/deploying"
echo "$TARGET" > "$STATE_DIR/deployed"
echo "$TARGET $(date -u +%Y-%m-%dT%H:%M:%SZ)" >> "$STATE_DIR/history"
echo "[deploy] success $TARGET"
