# Production Deployment Guide: VPS Edge Proxy & Automatic Office Dynamic IP Sync

This document is a step-by-step production runbook for deploying the **NGINX Edge Proxy** on your public VPS and configuring the **Automatic Dynamic IP Sync** with your office server.

---

## 1. How It Works (The Big Picture)

```text
Visitor (Internet)
       │
       ▼
 [ Public VPS ]  (Runs NGINX on ports 80 & 443)
       │
       ├─► Visitor for your other VPS apps:
       │     └─► Handled locally by existing configs in /etc/nginx/sites-enabled/
       │
       └─► Visitor for *.spspl.com or *.medicaent.in:
             └─► Proxies directly to your Office Router Public IP (e.g. 124.253.85.73)
                   │
                   ▼
       [ Office Router (Dynamic IP) ]
                   │
                   ▼
       [ Office Server (spit) ]
             (Runs all services & terminates HTTPS)
```

### Why this design is safe for production:
1. **Zero interference with existing VPS applications**:
   - `/etc/nginx/nginx.conf` is **100% untouched**.
   - Your existing virtual hosts in `/etc/nginx/sites-available/` and `sites-enabled/` remain **100% untouched**.
   - The office proxy is deployed as a single new site file: `/etc/nginx/sites-available/office-proxy`.
2. **Handles Dynamic Office IP Automatically**:
   - When the office router reboots or its dynamic public IP changes, a background script on the office server detects the change within 60 seconds and notifies the VPS.
   - The VPS updates `/etc/nginx/conf.d/office-upstream.conf`, validates the syntax (`nginx -t`), and reloads NGINX with **zero downtime**.

---

## 2. Setup on the VPS (Edge Proxy)

Perform these steps on your **public VPS**.

### Step 2.1: Deploy Upstream Definition & Virtual Host Site
From your project directory (e.g., `/opt/spspl`):

```bash
# 1. Copy the dynamic upstream configuration to conf.d
sudo cp nginx2/conf.d/office-upstream.conf /etc/nginx/conf.d/office-upstream.conf

# 2. Copy the site configuration to sites-available
sudo cp nginx2/sites-available/office-proxy /etc/nginx/sites-available/office-proxy

# 3. Enable the site in sites-enabled
sudo ln -sfn /etc/nginx/sites-available/office-proxy /etc/nginx/sites-enabled/office-proxy

# 4. Test NGINX configuration syntax
sudo nginx -t

# 5. Reload NGINX (zero-downtime)
sudo systemctl reload nginx
```
> *At this stage, NGINX is already forwarding port 80 traffic for SPSPL and Medica to your office server, while leaving all your other VPS websites untouched.*

---

### Step 2.2: Setup the Auto IP Updater Daemon on the VPS
The updater is a lightweight Python service that runs in the background and listens for IP updates from your office server.

```bash
# 1. Install the updater script to /usr/local/bin
sudo cp nginx2/ip-updater/server/update-server.py /usr/local/bin/update-server.py
sudo chmod +x /usr/local/bin/update-server.py

# 2. Generate a secure random token and create the configuration file
TOKEN=$(openssl rand -hex 24)
sudo tee /etc/nginx/update-office-ip.env <<EOF
BIND_HOST=0.0.0.0
PORT=8090
AUTH_TOKEN=$TOKEN
UPSTREAM_CONF_PATH=/etc/nginx/conf.d/office-upstream.conf
LOG_PATH=/var/log/nginx/office-ip-updater.log
EOF

# 3. Display and SAVE your secret token!
echo "=================================================="
echo "YOUR OFFICE SYNC TOKEN IS: $TOKEN"
echo "=================================================="
```

### Step 2.3: Allow Port 8090 in VPS Firewall
```bash
# If using UFW (Ubuntu/Debian):
sudo ufw allow 8090/tcp
sudo ufw reload
```

### Step 2.4: Enable and Start the Systemd Background Service
```bash
# 1. Copy the systemd service file
sudo cp nginx2/ip-updater/server/update-office-ip.service /etc/systemd/system/

# 2. Reload systemd, enable and start the service
sudo systemctl daemon-reload
sudo systemctl enable --now update-office-ip.service

# 3. Check that it is running healthy
sudo systemctl status update-office-ip.service
```

Quick check from the VPS terminal:
```bash
curl http://127.0.0.1:8090/health
# Expected output: {"status": "healthy", "service": "nginx2-office-ip-updater", ...}
```

---

## 3. Setup on the Office Server (`spit`)

Perform these steps on your **Office Server (`spit`)**.

### Step 3.1: Install the IP Detection Script
From your project directory (`/opt/spspl`):

```bash
sudo cp nginx2/ip-updater/client/office-ip-sync.sh /usr/local/bin/office-ip-sync.sh
sudo chmod +x /usr/local/bin/office-ip-sync.sh
```

### Step 3.2: Configure Connection to the VPS
Create `/etc/spspl/office-ip-sync.env` (replace `YOUR_VPS_PUBLIC_IP` and `YOUR_TOKEN_HERE` with the token generated in Step 2.2):

```bash
sudo mkdir -p /etc/spspl
sudo tee /etc/spspl/office-ip-sync.env <<EOF
VPS_WEBHOOK_URL=http://YOUR_VPS_PUBLIC_IP:8090/update-ip
AUTH_TOKEN=YOUR_TOKEN_HERE
CACHE_FILE=/var/run/spspl/last_office_ip
LOG_FILE=/var/log/spspl/office-ip-sync.log
EOF
```

### Step 3.3: Run an Initial Test Sync
Trigger a manual force-sync to test the connection:

```bash
sudo /usr/local/bin/office-ip-sync.sh --force
```

**Expected output:**
```text
IP change detected! Old: 'none', New: '124.253.85.73'. Sending update to VPS...
SUCCESS: VPS updated successfully. Response: {"status": "success", "message": "Office IP successfully updated to 124.253.85.73", "active_office_ip": "124.253.85.73"}
```

### Step 3.4: Enable the Automatic 1-Minute Timer
```bash
# 1. Copy the systemd service and timer units
sudo cp nginx2/ip-updater/client/office-ip-sync.service /etc/systemd/system/
sudo cp nginx2/ip-updater/client/office-ip-sync.timer /etc/systemd/system/

# 2. Reload systemd and start the timer
sudo systemctl daemon-reload
sudo systemctl enable --now office-ip-sync.timer

# 3. Verify timer is active and scheduled every minute
sudo systemctl list-timers office-ip-sync.timer
```

---

## 4. How to Test and Verify in Production

### Test 1: Verify Upstream File on VPS
On the VPS, check that the office IP was updated:
```bash
cat /etc/nginx/conf.d/office-upstream.conf
```
You should see:
```nginx
upstream office_backend_http {
    server <YOUR_CURRENT_OFFICE_IP>:80;
    keepalive 32;
}

upstream office_backend_https {
    server <YOUR_CURRENT_OFFICE_IP>:443;
    keepalive 32;
}
```

### Test 2: Verify End-to-End Traffic
From any outside computer or browser, make a request to one of your hostnames:
```bash
# HTTP should reach VPS, which proxies to Office Server:
curl -I http://opms.spspl.com
curl -I http://opms.medicaent.in
```

### Test 3: Verify Your Existing VPS Applications
Check that your other VPS websites are completely unaffected:
```bash
curl -I https://your-other-vps-website.com
```

---

## 5. Maintenance & Useful Commands

| Task | Command | Run On |
| :--- | :--- | :--- |
| **Watch VPS IP Updater logs** | `sudo tail -f /var/log/nginx/office-ip-updater.log` | VPS |
| **Watch Office IP Sync logs** | `sudo tail -f /var/log/spspl/office-ip-sync.log` | Office Server |
| **Check Updater Service status** | `sudo systemctl status update-office-ip.service` | VPS |
| **Restart Updater Service** | `sudo systemctl restart update-office-ip.service` | VPS |
| **Force manual IP sync** | `sudo /usr/local/bin/office-ip-sync.sh --force` | Office Server |
| **Check timer schedule** | `sudo systemctl status office-ip-sync.timer` | Office Server |

---

## 6. What Happens When the Office Router Reboots?

1. Office router restarts and receives a new dynamic public IP from the ISP.
2. Within **60 seconds**, the `office-ip-sync.timer` on the office server triggers `office-ip-sync.sh`.
3. The script detects that `CURRENT_IP != LAST_IP`.
4. It sends an authenticated HTTP POST request to the VPS webhook endpoint (`:8090/update-ip`).
5. The VPS daemon receives the new IP, validates its format, writes it into `/etc/nginx/conf.d/office-upstream.conf`, validates NGINX syntax with `nginx -t`, and reloads NGINX.
6. Traffic resumes flowing to the new office IP with **zero manual intervention**.
