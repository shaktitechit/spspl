#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# External Heartbeat Check (run via cron every 1-2 mins on VPS nginx2)
# Alerts if spit becomes unreachable over WireGuard or HTTPS.
# =============================================================================

TARGET_URL="${TARGET_URL:-https://app.spspl.com}"
WEBHOOK_URL="${WEBHOOK_URL:-}" # Optional Slack/Discord/Telegram webhook URL

if ! curl -fsS --max-time 8 -o /dev/null "${TARGET_URL}"; then
  MSG="[ALERT] spit unreachable at $(date -u +%Y-%m-%dT%H:%M:%SZ) (${TARGET_URL})"
  echo "${MSG}" >&2
  if [ -n "${WEBHOOK_URL}" ]; then
    curl -fsS -X POST -H 'Content-Type: application/json' \
      -d "{\"text\":\"${MSG}\"}" "${WEBHOOK_URL}" >/dev/null || true
  fi
  exit 1
fi
