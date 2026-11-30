# NGINX2 Auto Dynamic IP Updater — End-to-End Guide

This system automatically detects when your office router's dynamic public IP changes, notifies your VPS, updates the NGINX upstream files, and reloads NGINX with zero downtime.

---

## Architecture Flow

```text
[ Office Server: spit ]                              [ VPS: NGINX2 Edge Proxy ]
       │                                                         │
Every 1 minute (systemd timer):                                  │
1. Checks public IP via ipify/ifconfig                           │
2. If IP changed:                                                │
   └─► POST http://<VPS_IP>:8090/update-ip ──────────────────────► (Authenticated Webhook)
       (Bearer token)                                            │
                                                        3. Validates token & IP format
                                                        4. Writes to:
                                                           - /etc/nginx/upstream-office-443.conf
                                                           - /etc/nginx/upstream-office-80.conf
                                                        5. Runs `nginx -t` validation
                                                        6. Reloads NGINX (`systemctl reload nginx`)
```

---

## Part 1: Setup on the VPS (Edge Proxy)

Run these commands on your **VPS**:

### 1.1 Copy NGINX Upstream Files & Main Config
From the `nginx2` folder:
```bash
# 1. Copy initial upstream definition files
sudo cp nginx2/upstream-office-443.conf /etc/nginx/
sudo cp nginx2/upstream-office-80.conf /etc/nginx/

# 2. Deploy NGINX2 main configuration (if not already done)
sudo cp nginx2/nginx.conf /etc/nginx/nginx.conf
sudo nginx -t && sudo systemctl reload nginx
```

### 1.2 Install the Webhook Receiver Daemon
```bash
# 1. Install update script
sudo cp nginx2/ip-updater/server/update-server.py /usr/local/bin/
sudo chmod +x /usr/local/bin/update-server.py

# 2. Create environment file with a strong random secret token
TOKEN=$(openssl rand -hex 24)
sudo tee /etc/nginx/update-office-ip.env <<EOF
BIND_HOST=0.0.0.0
PORT=8090
AUTH_TOKEN=$TOKEN
UPSTREAM_443_PATH=/etc/nginx/upstream-office-443.conf
UPSTREAM_80_PATH=/etc/nginx/upstream-office-80.conf
LOG_PATH=/var/log/nginx/office-ip-updater.log
EOF

echo "Your AUTH_TOKEN is: $TOKEN"
# SAVE THIS TOKEN for the Office Server!
```

### 1.3 Open Firewall Port (8090)
```bash
# If using UFW:
sudo ufw allow 8090/tcp
sudo ufw reload
```

### 1.4 Enable and Start the Systemd Service
```bash
# 1. Copy systemd service unit
sudo cp nginx2/ip-updater/server/update-office-ip.service /etc/systemd/system/

# 2. Reload systemd, enable and start service
sudo systemctl daemon-reload
sudo systemctl enable --now update-office-ip.service

# 3. Verify it is running
sudo systemctl status update-office-ip.service
```

Test the health endpoint:
```bash
curl http://127.0.0.1:8090/health
# Expected output: {"status": "healthy", "service": "nginx2-office-ip-updater", ...}
```

---

## Part 2: Setup on the Office Server (`spit`)

Run these commands on your **Office Server** (`spit`):

### 2.1 Install the Sync Script
```bash
sudo cp nginx2/ip-updater/client/office-ip-sync.sh /usr/local/bin/
sudo chmod +x /usr/local/bin/office-ip-sync.sh
```

### 2.2 Configure Connection to the VPS
Create `/etc/spspl/office-ip-sync.env` (replace `YOUR_VPS_PUBLIC_IP` and `YOUR_TOKEN` with the token generated in step 1.2):

```bash
sudo mkdir -p /etc/spspl
sudo tee /etc/spspl/office-ip-sync.env <<EOF
VPS_WEBHOOK_URL=http://YOUR_VPS_PUBLIC_IP:8090/update-ip
AUTH_TOKEN=PASTE_THE_TOKEN_FROM_STEP_1_2_HERE
CACHE_FILE=/var/run/spspl/last_office_ip
LOG_FILE=/var/log/spspl/office-ip-sync.log
EOF
```

### 2.3 Run a Manual Test Run
```bash
sudo /usr/local/bin/office-ip-sync.sh --force
```
*Expected log output*:
`IP change detected! Old: 'none', New: '124.253.85.73'. Sending update to VPS...`
`SUCCESS: VPS updated successfully.`

Check the VPS: `/etc/nginx/upstream-office-443.conf` will immediately contain your current office IP!

### 2.4 Enable 1-Minute Automatic Sync Timer
```bash
# 1. Copy systemd unit and timer
sudo cp nginx2/ip-updater/client/office-ip-sync.service /etc/systemd/system/
sudo cp nginx2/ip-updater/client/office-ip-sync.timer /etc/systemd/system/

# 2. Reload systemd and enable timer
sudo systemctl daemon-reload
sudo systemctl enable --now office-ip-sync.timer

# 3. Verify timer is active
sudo systemctl list-timers office-ip-sync.timer
```

*(Alternatively, if you prefer standard cron instead of systemd timer:)*
```bash
echo "* * * * * root /usr/local/bin/office-ip-sync.sh >/dev/null 2>&1" | sudo tee /etc/cron.d/office-ip-sync
```

---

## Part 3: Monitoring & Logs

### On the VPS:
```bash
# Live log of incoming IP updates:
tail -f /var/log/nginx/office-ip-updater.log

# Current upstream IP:
cat /etc/nginx/upstream-office-443.conf
```

### On the Office Server:
```bash
# Live log of IP checks:
tail -f /var/log/spspl/office-ip-sync.log
```
