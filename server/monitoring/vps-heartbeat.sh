#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# External Heartbeat Check (run via cron every 1-2 mins on VPS nginx2)
# Alerts via Gmail SMTP and/or Webhook if spit becomes unreachable.
# =============================================================================

TARGET_URL="${TARGET_URL:-https://app.spspl.com}"
WEBHOOK_URL="${WEBHOOK_URL:-}"
GMAIL_USER="${GMAIL_USER:-}"
GMAIL_APP_PASSWORD="${GMAIL_APP_PASSWORD:-}"
ALERT_TO="${ALERT_TO:-${GMAIL_USER}}"

if ! curl -fsS --max-time 8 -o /dev/null "${TARGET_URL}"; then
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
fi
