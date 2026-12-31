#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# External Heartbeat Check (run via cron every 1-2 mins on VPS nginx2)
# Alerts via Gmail SMTP and/or Webhook if spit becomes unreachable.
# =============================================================================

TARGET_URL="${TARGET_URL:-https://app.spspl.com}"
RESOLVE_IP="${RESOLVE_IP:-}" # Optional: e.g. 10.50.0.2 to test over WireGuard without NAT hairpin
COOLDOWN_SEC="${COOLDOWN_SEC:-900}" # 15 min cooldown between repeat alerts
STATE_FILE="${STATE_FILE:-/tmp/spit-heartbeat-last-alert}"
WEBHOOK_URL="${WEBHOOK_URL:-}"
GMAIL_USER="${GMAIL_USER:-}"
GMAIL_APP_PASSWORD="${GMAIL_APP_PASSWORD:-}"
ALERT_TO="${ALERT_TO:-${GMAIL_USER}}"

CURL_ARGS=(-fsS --max-time 8 --retry 2 --retry-delay 2 -o /dev/null)
if [ -n "${RESOLVE_IP}" ]; then
  HOST_PORT="$(echo "${TARGET_URL}" | sed -E 's|^https?://([^/]+).*|\1|')"
  HOST="${HOST_PORT%%:*}"
  PORT="${HOST_PORT#*:}"
  if [ "${PORT}" = "${HOST}" ]; then
    case "${TARGET_URL}" in
      https://*) PORT=443 ;;
      *) PORT=80 ;;
    esac
  fi
  CURL_ARGS+=(--resolve "${HOST}:${PORT}:${RESOLVE_IP}")
fi

if ! curl "${CURL_ARGS[@]}" "${TARGET_URL}"; then
  NOW_SEC="$(date +%s)"
  LAST_SEC=0
  if [ -f "${STATE_FILE}" ]; then
    LAST_SEC="$(cat "${STATE_FILE}" 2>/dev/null || echo 0)"
  fi
  if [ $((NOW_SEC - LAST_SEC)) -lt "${COOLDOWN_SEC}" ]; then
    exit 1
  fi
  echo "${NOW_SEC}" > "${STATE_FILE}"

  MSG="[ALERT] spit unreachable at $(date -u +%Y-%m-%dT%H:%M:%SZ) (${TARGET_URL})"
  echo "${MSG}" >&2

  if [ -n "${WEBHOOK_URL}" ]; then
    curl -fsS -X POST -H 'Content-Type: application/json' \
      -d "{\"text\":\"${MSG}\"}" "${WEBHOOK_URL}" >/dev/null || true
  fi

  if [ -n "${GMAIL_USER}" ] && [ -n "${GMAIL_APP_PASSWORD}" ] && [ -n "${ALERT_TO}" ]; then
    curl -fsS --ssl-reqd \
      --url "smtps://smtp.gmail.com:465" \
      --user "${GMAIL_USER}:${GMAIL_APP_PASSWORD}" \
      --mail-from "${GMAIL_USER}" \
      --mail-rcpt "${ALERT_TO}" \
      -T - <<EOF >/dev/null || true
From: spit Monitor <${GMAIL_USER}>
To: ${ALERT_TO}
Subject: [ALERT] spit unreachable (${TARGET_URL})

${MSG}
EOF
  fi

  exit 1
else
  rm -f "${STATE_FILE}"
fi
