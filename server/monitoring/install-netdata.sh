#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# spit — Phase 3: Install Netdata (bound to 127.0.0.1:19999) + NGINX/Redis jobs
# =============================================================================

echo "[1/4] Installing Netdata..."
curl -fsSL https://get.netdata.cloud/kickstart.sh | sh -s -- --non-interactive --disable-telemetry

echo "[2/4] Binding Netdata web UI strictly to 127.0.0.1:19999..."
sudo tee /etc/netdata/netdata.conf > /dev/null <<'EOF'
[web]
    bind to = 127.0.0.1
    default port = 19999
EOF

echo "[3/4] Configuring NGINX stub_status & Redis collectors..."
sudo mkdir -p /etc/netdata/go.d
sudo tee /etc/netdata/go.d/nginx.conf > /dev/null <<'EOF'
jobs:
  - name: local_nginx
    url: http://127.0.0.1:8081/nginx_status
EOF

sudo tee /etc/netdata/go.d/redis.conf > /dev/null <<'EOF'
jobs:
  - name: redis_prod
    address: 'redis://127.0.0.1:7014'
  - name: redis_dev
    address: 'redis://127.0.0.1:5014'
EOF

echo "[4/4] Restarting Netdata..."
sudo systemctl restart netdata
sudo systemctl status netdata --no-pager
