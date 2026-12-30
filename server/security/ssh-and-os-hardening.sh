#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# spit — Phase A: SSH, NTP & OS Access Hardening
# =============================================================================

SSHD_DROPIN="/etc/ssh/sshd_config.d/99-spit-hardening.conf"
TARGET_USER="${SUDO_USER:-$(whoami)}"
USER_HOME="$(getent passwd "${TARGET_USER}" | cut -d: -f6)"

echo "[1/4] Checking for authorized SSH keys before disabling password auth..."
if [ ! -s "${USER_HOME}/.ssh/authorized_keys" ] && [ ! -s "/root/.ssh/authorized_keys" ]; then
  echo "ERROR: No authorized_keys found for ${TARGET_USER} or root." >&2
  echo "Add your SSH public key to ${USER_HOME}/.ssh/authorized_keys before running this script." >&2
  exit 1
fi

echo "[2/4] Writing SSH hardening drop-in to ${SSHD_DROPIN}..."
sudo mkdir -p /etc/ssh/sshd_config.d
sudo tee "${SSHD_DROPIN}" > /dev/null <<'EOF'
# Managed by spit server/security/ssh-and-os-hardening.sh
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
MaxAuthTries 3
LoginGraceTime 30
X11Forwarding no
AllowAgentForwarding no
AllowTcpForwarding local
EOF

echo "[3/4] Validating sshd configuration..."
sudo sshd -t
sudo systemctl reload ssh || sudo systemctl reload sshd

echo "[4/4] Ensuring NTP time synchronization is active..."
if systemctl list-unit-files | grep -q '^chrony\.service'; then
  sudo systemctl enable --now chrony
elif systemctl list-unit-files | grep -q '^systemd-timesyncd\.service'; then
  sudo systemctl enable --now systemd-timesyncd
fi
sudo timedatectl set-ntp true || true
timedatectl status | grep -E 'Local time|System clock synchronized|NTP service' || true

echo "SSH & NTP hardening complete."
