#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# spit — Install spit-host-agent (127.0.0.1:9110)
# Provides allowlisted host metrics & firewall/CrowdSec/NGINX ops to ops-dashboard.
# =============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="/etc/spit-host-agent.env"

if ! command -v node >/dev/null 2>&1; then
  echo "ERROR: node is required on the host to run spit-host-agent." >&2
  exit 1
fi

if [ ! -f "${ENV_FILE}" ]; then
  TOKEN="$(openssl rand -hex 32)"
  sudo tee "${ENV_FILE}" > /dev/null <<EOF
HOST_AGENT_PORT=9110
HOST_AGENT_TOKEN=${TOKEN}
BACKUP_SCRIPT_PATH=/opt/medica/server/security/backup-firewall-configs.sh
EOF
  sudo chmod 600 "${ENV_FILE}"
  echo "Generated ${ENV_FILE}. Add HOST_AGENT_TOKEN=${TOKEN} to server/ops-dashboard/.env"
else
  echo "${ENV_FILE} already exists (preserving existing token)."
fi

sudo cp "${SCRIPT_DIR}/spit-host-agent.service" /etc/systemd/system/spit-host-agent.service
sudo systemctl daemon-reload
sudo systemctl enable --now spit-host-agent
sudo systemctl status spit-host-agent --no-pager
