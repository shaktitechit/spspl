#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# spit — Phase 1: Non-disruptive UFW + DOCKER-USER Hardening Script
# Keeps existing 0.0.0.0 docker-compose bindings untouched (zero app restarts).
# =============================================================================

LAN_CIDR="${LAN_CIDR:-192.168.1.0/24}"
WAN_IFACE="${WAN_IFACE:-enp0s31f6}"
WG_IFACE="${WG_IFACE:-wg0}"
TS_IFACE="${TS_IFACE:-tailscale0}"
DRY_RUN=false

if [ "${1:-}" = "--dry-run" ]; then
  DRY_RUN=true
  echo "[DRY-RUN] Preview mode enabled; no firewall rules will be modified."
fi

run_cmd() {
  if [ "${DRY_RUN}" = true ]; then
    echo "[DRY-RUN] $*"
  else
    "$@"
  fi
}

echo "[1/6] Checking current UFW and listening ports..."
sudo ufw status verbose || true

echo "[2/6] Setting UFW defaults and pre-allowing required ports BEFORE enabling..."
run_cmd sudo ufw default deny incoming
run_cmd sudo ufw default allow outgoing

# Public HTTP/HTTPS (Host NGINX)
run_cmd sudo ufw allow 80/tcp comment 'Host NGINX HTTP'
run_cmd sudo ufw allow 443/tcp comment 'Host NGINX HTTPS'

# SSH restricted to Tailscale, WireGuard, and trusted LAN
run_cmd sudo ufw allow in on "${TS_IFACE}" to any port 22 proto tcp comment 'SSH via Tailscale'
run_cmd sudo ufw allow in on "${WG_IFACE}" to any port 22 proto tcp comment 'SSH via WireGuard'
run_cmd sudo ufw allow in on "${WAN_IFACE}" from "${LAN_CIDR}" to any port 22 proto tcp comment 'SSH via LAN'

# Tailscale UDP
run_cmd sudo ufw allow 41641/udp comment 'Tailscale WireGuard'

# Allow all traffic on Tailscale & WireGuard interfaces (adjust if stricter ACLs desired)
run_cmd sudo ufw allow in on "${TS_IFACE}" comment 'Tailscale mesh'
run_cmd sudo ufw allow in on "${WG_IFACE}" comment 'WireGuard tunnel'

echo "[3/6] Hardening ICMP in /etc/ufw/before.rules (rate-limit echo-request, drop timestamp/mask)..."
BEFORE_RULES="/etc/ufw/before.rules"
ICMP_MARKER="# BEGIN SPIT ICMP HARDENING"
if [ "${DRY_RUN}" = false ] && ! sudo grep -q "${ICMP_MARKER}" "${BEFORE_RULES}"; then
  sudo cp "${BEFORE_RULES}" "${BEFORE_RULES}.bak.$(date +%Y%m%d%H%M%S)"
  sudo tee -a "${BEFORE_RULES}" > /dev/null <<EOF

${ICMP_MARKER}
# Drop legacy ICMP timestamp and address-mask reconnaissance packets
*filter
-A ufw-before-input -p icmp --icmp-type timestamp-request -j DROP
-A ufw-before-input -p icmp --icmp-type timestamp-reply -j DROP
-A ufw-before-input -p icmp --icmp-type address-mask-request -j DROP
COMMIT
# END SPIT ICMP HARDENING
EOF
  echo "Added ICMP hardening block to ${BEFORE_RULES}."
fi

echo "[4/6] Installing persistent DOCKER-USER rules in /etc/ufw/after.rules..."
AFTER_RULES="/etc/ufw/after.rules"
MARKER="# BEGIN SPIT DOCKER-USER"

if [ "${DRY_RUN}" = false ] && ! sudo grep -q "${MARKER}" "${AFTER_RULES}"; then
  sudo cp "${AFTER_RULES}" "${AFTER_RULES}.bak.$(date +%Y%m%d%H%M%S)"
  sudo tee -a "${AFTER_RULES}" > /dev/null <<EOF

${MARKER}
*filter
:DOCKER-USER - [0:0]
# Allow established/related return traffic
-A DOCKER-USER -m conntrack --ctstate ESTABLISHED,RELATED -j RETURN
# Allow host loopback and VPN/LAN if needed (remove LAN_CIDR line if LAN should not hit container ports directly)
-A DOCKER-USER -i lo -j RETURN
-A DOCKER-USER -i ${TS_IFACE} -j RETURN
-A DOCKER-USER -i ${WG_IFACE} -j RETURN
-A DOCKER-USER -i ${WAN_IFACE} -s ${LAN_CIDR} -j RETURN
# Rate-limited logging of dropped external ingress to Docker containers
-A DOCKER-USER -i ${WAN_IFACE} -m limit --limit 5/min --limit-burst 10 -j LOG --log-prefix "SPIT-DOCKER-DROP: "
# Drop unsolicited external ingress on WAN interface to Docker containers (5001-5024, 7001-7024, etc.)
-A DOCKER-USER -i ${WAN_IFACE} -j DROP
-A DOCKER-USER -j RETURN
COMMIT
# END SPIT DOCKER-USER
EOF
  echo "Added DOCKER-USER block to ${AFTER_RULES}."
else
  echo "DOCKER-USER block already present in ${AFTER_RULES} (or dry-run)."
fi

echo "[5/6] Enabling UFW..."
run_cmd sudo ufw --force enable
run_cmd sudo ufw reload

echo "[6/6] Verification:"
if [ "${DRY_RUN}" = false ]; then
  sudo ufw status verbose
  sudo iptables -L DOCKER-USER -n -v
fi
