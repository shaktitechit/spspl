#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# spit — Phase 1: Install CrowdSec + Firewall Bouncer
# =============================================================================

echo "[1/4] Adding CrowdSec repository and installing CrowdSec + iptables bouncer..."
curl -s https://install.crowdsec.net | sudo sh
sudo apt-get update
sudo apt-get install -y crowdsec crowdsec-firewall-bouncer-iptables

echo "[2/4] Installing core collections..."
sudo cscli collections install crowdsecurity/linux
sudo cscli collections install crowdsecurity/sshd
sudo cscli collections install crowdsecurity/nginx
sudo cscli collections install crowdsecurity/http-cve
sudo cscli collections install crowdsecurity/base-http-scenarios

echo "[3/4] Installing acquisition & whitelist configs..."
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
sudo cp "${SCRIPT_DIR}/acquis.yaml" /etc/crowdsec/acquis.d/spit.yaml
sudo mkdir -p /etc/crowdsec/parsers/s02-enrich
sudo cp "${SCRIPT_DIR}/spit-whitelist.yaml" /etc/crowdsec/parsers/s02-enrich/spit-whitelist.yaml

echo "[4/4] Enabling and restarting CrowdSec..."
sudo systemctl enable --now crowdsec
sudo systemctl restart crowdsec
sudo systemctl enable --now crowdsec-firewall-bouncer

echo "CrowdSec status:"
sudo cscli metrics
sudo cscli decisions list
