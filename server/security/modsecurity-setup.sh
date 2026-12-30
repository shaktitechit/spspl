#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# spit — Phase C: Install ModSecurity v3 + OWASP CRS for NGINX (DetectionOnly)
# Starts in DetectionOnly mode so false positives can be audited before blocking.
# =============================================================================

echo "[1/5] Installing ModSecurity NGINX module and OWASP CRS..."
sudo apt-get update
sudo apt-get install -y libnginx-mod-http-modsecurity modsecurity-crs

echo "[2/5] Preparing /etc/nginx/modsec configuration..."
sudo mkdir -p /etc/nginx/modsec

if [ -f /etc/modsecurity/modsecurity.conf-recommended ]; then
  sudo cp /etc/modsecurity/modsecurity.conf-recommended /etc/nginx/modsec/modsecurity.conf
elif [ -f /etc/modsecurity/modsecurity.conf ]; then
  sudo cp /etc/modsecurity/modsecurity.conf /etc/nginx/modsec/modsecurity.conf
else
  echo "ERROR: Could not find base modsecurity.conf" >&2
  exit 1
fi

# Keep in DetectionOnly initially; switch to 'SecRuleEngine On' after tuning
sudo sed -i 's/^SecRuleEngine .*/SecRuleEngine DetectionOnly/' /etc/nginx/modsec/modsecurity.conf

# Ensure audit log goes to /var/log/nginx/modsec_audit.log
if sudo grep -q '^SecAuditLog ' /etc/nginx/modsec/modsecurity.conf; then
  sudo sed -i 's|^SecAuditLog .*|SecAuditLog /var/log/nginx/modsec_audit.log|' /etc/nginx/modsec/modsecurity.conf
else
  echo 'SecAuditLog /var/log/nginx/modsec_audit.log' | sudo tee -a /etc/nginx/modsec/modsecurity.conf > /dev/null
fi

echo "[3/5] Linking OWASP Core Rule Set (CRS)..."
CRS_SETUP="/usr/share/modsecurity-crs/owasp-crs.load"
sudo tee /etc/nginx/modsec/main.conf > /dev/null <<'EOF'
Include /etc/nginx/modsec/modsecurity.conf
Include /etc/modsecurity/crs/crs-setup.conf
Include /usr/share/modsecurity-crs/rules/*.conf
EOF

if [ ! -f /etc/modsecurity/crs/crs-setup.conf ] && [ -f /usr/share/modsecurity-crs/crs-setup.conf ]; then
  sudo mkdir -p /etc/modsecurity/crs
  sudo cp /usr/share/modsecurity-crs/crs-setup.conf /etc/modsecurity/crs/crs-setup.conf
fi

echo "[4/5] Enabling ModSecurity in /etc/nginx/conf.d/modsecurity.conf..."
sudo tee /etc/nginx/conf.d/modsecurity.conf > /dev/null <<'EOF'
modsecurity on;
modsecurity_rules_file /etc/nginx/modsec/main.conf;
EOF

echo "[5/5] Testing NGINX configuration..."
sudo nginx -t
echo "ModSecurity installed in DetectionOnly mode."
echo "Review /var/log/nginx/modsec_audit.log, then reload NGINX: sudo systemctl reload nginx"
echo "Once false positives are tuned, switch SecRuleEngine to On in /etc/nginx/modsec/modsecurity.conf."
