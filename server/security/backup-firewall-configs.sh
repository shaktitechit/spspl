#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# spit — Offline Firewall & Security Config Backup
# Exports UFW, iptables/nftables, CrowdSec, and NGINX configs to a tarball.
# Copy the resulting archive off-host (e.g. via scp/rsync to admin workstation).
# =============================================================================

BACKUP_ROOT="${BACKUP_ROOT:-/opt/backups/security-configs}"
STAMP="$(date +%Y%m%d-%H%M%S)"
STAGE_DIR="$(mktemp -d)"
ARCHIVE="${BACKUP_ROOT}/spit-security-backup-${STAMP}.tar.gz"

trap 'rm -rf "${STAGE_DIR}"' EXIT

sudo mkdir -p "${BACKUP_ROOT}"
chmod 700 "${BACKUP_ROOT}" 2>/dev/null || true

mkdir -p "${STAGE_DIR}/etc"
for dir in /etc/ufw /etc/crowdsec /etc/nginx /etc/ssh/sshd_config.d; do
  if [ -d "${dir}" ]; then
    sudo cp -a "${dir}" "${STAGE_DIR}/etc/"
  fi
done

sudo iptables-save > "${STAGE_DIR}/iptables-save.rules" 2>/dev/null || true
if command -v nft >/dev/null 2>&1; then
  sudo nft list ruleset > "${STAGE_DIR}/nft-ruleset.nft" 2>/dev/null || true
fi
sudo ufw status verbose > "${STAGE_DIR}/ufw-status.txt" 2>/dev/null || true

sudo tar -czf "${ARCHIVE}" -C "${STAGE_DIR}" .
sudo chmod 600 "${ARCHIVE}"

echo "Security & firewall backup created: ${ARCHIVE}"
echo "Copy off-host with: scp spit:${ARCHIVE} ./"
