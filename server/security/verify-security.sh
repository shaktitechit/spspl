#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# spit — Phase E: Automated Host Security & Firewall Verification Script
# Safe to run on production (read-only checks + optional CrowdSec test ban).
# =============================================================================

TARGET_HOST="${TARGET_HOST:-http://127.0.0.1}"

echo "=== [1/6] UFW & DOCKER-USER Firewall ==="
sudo ufw status verbose | head -n 25
sudo iptables -L DOCKER-USER -n -v

echo ""
echo "=== [2/6] SSH & NTP Hardening ==="
sudo sshd -T 2>/dev/null | grep -E '^(permitrootlogin|passwordauthentication|pubkeyauthentication|maxauthtries) ' || true
timedatectl status | grep -E 'System clock synchronized|NTP service' || true

echo ""
echo "=== [3/6] CrowdSec Engine & Bouncer ==="
sudo cscli bouncers list
sudo cscli metrics | head -n 30

echo ""
echo "=== [4/6] NGINX Config, Sensitive File Block & Security Headers ==="
sudo nginx -t
for path in "/.env" "/.git/config"; do
  CODE=$(curl -s -o /dev/null -w '%{http_code}' "${TARGET_HOST}${path}" || echo "000")
  echo "GET ${TARGET_HOST}${path} -> HTTP ${CODE} (expected 403 or 404)"
done
curl -sI "${TARGET_HOST}/" | grep -iE '^(server:|x-content-type-options:|x-frame-options:|referrer-policy:)' || true

echo ""
echo "=== [5/6] Internal Monitoring Port Bindings ==="
ss -tlnp | grep -E ':(19999|3001|3100|8081|2375)\b' || true

echo ""
echo "=== [6/6] CrowdSec Ban/Unban Workflow Test (192.0.2.99 TEST-NET-1) ==="
if [ "${TEST_CROWDSEC_BAN:-false}" = "true" ]; then
  sudo cscli decisions add --ip 192.0.2.99 --duration 2m --reason "spit-verify-test"
  sudo cscli decisions list | grep -F "192.0.2.99" || true
  sudo cscli decisions delete --ip 192.0.2.99
  echo "CrowdSec ban/unban test passed."
else
  echo "Skipped live ban test (run with TEST_CROWDSEC_BAN=true to test)."
fi
