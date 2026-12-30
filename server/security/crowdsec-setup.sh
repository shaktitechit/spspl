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

echo "[3/5] Installing acquisition, whitelist & remediation profiles..."
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
sudo cp "${SCRIPT_DIR}/acquis.yaml" /etc/crowdsec/acquis.d/spit.yaml
sudo mkdir -p /etc/crowdsec/parsers/s02-enrich
sudo cp "${SCRIPT_DIR}/spit-whitelist.yaml" /etc/crowdsec/parsers/s02-enrich/spit-whitelist.yaml
sudo cp "${SCRIPT_DIR}/profiles.yaml" /etc/crowdsec/profiles.yaml

echo "[4/5] Enabling weekly hub updates & restarting CrowdSec..."
sudo tee /etc/cron.weekly/crowdsec-hub-upgrade > /dev/null <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
cscli hub update && cscli hub upgrade && systemctl reload crowdsec
EOF
sudo chmod +x /etc/cron.weekly/crowdsec-hub-upgrade

sudo systemctl enable --now crowdsec
sudo systemctl restart crowdsec
sudo systemctl enable --now crowdsec-firewall-bouncer

echo "[5/5] CrowdSec & bouncer verification:"
sudo cscli bouncers list
sudo cscli metrics
sudo cscli decisions list
