# `spit` Server Infrastructure & Standalone Ops Dashboard

This directory contains the complete, isolated server-hardening, NGINX traffic management, monitoring, and standalone observability dashboard codebase for **`spit`** (Ubuntu 26.04.1 LTS).

Everything here is designed to deploy **without modifying existing `docker-compose*.yml` files, changing `0.0.0.0` container bindings, or restarting running `opms` / `medica` containers**.

---

## Documentation Index

| Phase | Guide | Scope |
| :--- | :--- | :--- |
| **Runbook** | [COMMANDS.md](file:///Users/macbook/Desktop/one-stop/opms-spspl/server/docs/COMMANDS.md) | Copy-paste command runbook for all 4 phases + Day-2 ops |
| **Access & IR** | [ACCESS_AND_IR.md](file:///Users/macbook/Desktop/one-stop/opms-spspl/server/docs/ACCESS_AND_IR.md) | SSH/OS hardening, emergency IP blocking, offline backups, and security testing |
| **Phase 1** | [PHASE1_SECURITY.md](file:///Users/macbook/Desktop/one-stop/opms-spspl/server/docs/PHASE1_SECURITY.md) | UFW, `DOCKER-USER` iptables protection, Tailscale/WireGuard safety, CrowdSec + bouncer |
| **Phase 2** | [PHASE2_TRAFFIC.md](file:///Users/macbook/Desktop/one-stop/opms-spspl/server/docs/PHASE2_TRAFFIC.md) | Real-IP restoration, JSON API metrics log, rate/connection limits, `/nginx_status`, consolidated upstreams |
| **Phase 3** | [PHASE3_MONITORING.md](file:///Users/macbook/Desktop/one-stop/opms-spspl/server/docs/PHASE3_MONITORING.md) | Netdata (`127.0.0.1:19999`), Uptime Kuma (`127.0.0.1:3001`), GoAccess + GeoIP2, VPS heartbeat |
| **Phase 4** | [PHASE4_OPS_DASHBOARD.md](file:///Users/macbook/Desktop/one-stop/opms-spspl/server/docs/PHASE4_OPS_DASHBOARD.md) | Standalone `spit-ops-dashboard` app (`127.0.0.1:3100`), `.env` config, REST API, deployment |

---

## Directory Layout

```text
server/
├── README.md
├── docs/
│   ├── PHASE1_SECURITY.md
│   ├── PHASE2_TRAFFIC.md
│   ├── PHASE3_MONITORING.md
│   └── PHASE4_OPS_DASHBOARD.md
├── security/                 # Phase 1: UFW + DOCKER-USER + CrowdSec
│   ├── ufw-docker-setup.sh
│   ├── crowdsec-setup.sh
│   └── acquis.yaml
├── nginx/                    # Phase 2: Real-IP, JSON metrics, rate limits, status
│   ├── conf.d/
│   │   ├── real-ip.conf
│   │   ├── metrics-and-ratelimit.conf
│   │   └── upstreams-consolidated.conf.example
│   └── sites-available/
│       └── spit-internal.conf
├── monitoring/               # Phase 3: Netdata, Uptime Kuma, GoAccess, VPS heartbeat
│   ├── docker-compose.monitoring.yml
│   ├── install-netdata.sh
│   └── vps-heartbeat.sh
└── ops-dashboard/            # Phase 4: Standalone Centralized Ops Dashboard App
    ├── docker-compose.ops.yml
    ├── Dockerfile
    ├── .env.example
    ├── package.json
    ├── src/
    └── public/
```

---

## Quick-Start Rollout Order

1. **Phase 1**: Run `sudo ./server/security/ufw-docker-setup.sh` then `sudo ./server/security/crowdsec-setup.sh`.
2. **Phase 2**: Copy `server/nginx/conf.d/{real-ip,metrics-and-ratelimit}.conf` and `server/nginx/sites-available/spit-internal.conf`, then `sudo nginx -t && sudo systemctl reload nginx`.
3. **Phase 3**: Run `sudo ./server/monitoring/install-netdata.sh`, add `GeoLite2-Country.mmdb`, and start `docker compose -f server/monitoring/docker-compose.monitoring.yml up -d`.
4. **Phase 4**: Create `.env` from `.env.example` (with `CROWDSEC_API_KEY` from `sudo cscli bouncers add ops-dashboard`) and run `docker compose -f server/ops-dashboard/docker-compose.ops.yml up -d --build`.
