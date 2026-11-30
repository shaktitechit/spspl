# NGINX2 — Modular Edge Proxy (Sites-Available Architecture)

> **Complete Step-by-Step Production Guide**: See [docs/PRODUCTION_EDGE_PROXY_GUIDE.md](../docs/PRODUCTION_EDGE_PROXY_GUIDE.md) for full production deployment instructions with diagrams, verification tests, and troubleshooting.

This setup uses the **standard Linux NGINX infrastructure**:
- **`/etc/nginx/nginx.conf` is left 100% UNTOUCHED**.
- **All existing VPS applications in `sites-available/` and `sites-enabled/` remain 100% UNTOUCHED**.
- The office proxy is deployed cleanly as an isolated site in `/etc/nginx/sites-available/office-proxy`.
- Upstream IP definitions live in `/etc/nginx/conf.d/office-upstream.conf`.

---

## Architecture

```text
/etc/nginx/
├── nginx.conf                                (Standard OS file — UNTOUCHED)
├── conf.d/
│   └── office-upstream.conf                  (Dynamic Upstream IP definitions)
├── sites-available/
│   ├── your-existing-app.conf                (UNTOUCHED)
│   └── office-proxy                          (NEW: SPSPL + Medica Proxy)
└── sites-enabled/
    ├── your-existing-app.conf                (UNTOUCHED)
    └── office-proxy -> ../sites-available/office-proxy
```

```text
Visitor on Internet
       │
       ▼
[ VPS NGINX (Port 80 & 443) ]
       │
       ├─► Domain: *.spspl.com or *.medicaent.in
       │     └─► Reverse-proxies with SNI to Office Server (124.253.85.73:80 / 443)
       │
       └─► Any other domain / existing VPS apps
             └─► Handled normally by your existing sites in /etc/nginx/sites-enabled/
```

---

## Deployment Steps on the VPS

### Step 1: Copy Upstream Definition to `conf.d`
```bash
sudo cp nginx2/conf.d/office-upstream.conf /etc/nginx/conf.d/office-upstream.conf
```

### Step 2: Copy and Enable the Virtual Host Site
```bash
# 1. Copy site configuration
sudo cp nginx2/sites-available/office-proxy /etc/nginx/sites-available/office-proxy

# 2. Enable it via symlink
sudo ln -sfn /etc/nginx/sites-available/office-proxy /etc/nginx/sites-enabled/office-proxy
```

### Step 3: Test Syntax and Reload NGINX
```bash
sudo nginx -t && sudo systemctl reload nginx
```
*Your existing VPS applications and the new Office Proxy are now both active!*

---

## Dynamic Office IP Auto-Sync

When your office router dynamic IP changes, the auto-updater updates `/etc/nginx/conf.d/office-upstream.conf` and reloads NGINX with zero downtime.

Follow [ip-updater/README.md](ip-updater/README.md) for full instructions:
1. Run `update-server.py` daemon on the VPS (port 8090).
2. Run `office-ip-sync.sh` 1-minute timer on the office server (`spit`).
