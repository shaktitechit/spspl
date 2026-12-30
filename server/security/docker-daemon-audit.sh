#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# spit — Phase D: Docker Daemon & Container Security Audit
# Verifies daemon API exposure, privileged containers, and published ports.
# =============================================================================

echo "[1/4] Checking if Docker daemon exposes TCP API (2375/2376)..."
if ss -tlnp 2>/dev/null | grep -E ':(2375|2376)\b' | grep -v '127\.0\.0\.1'; then
  echo "WARNING: Docker daemon TCP port appears exposed on non-loopback!" >&2
else
  echo "OK: No public Docker daemon TCP API detected."
fi

echo "[2/4] Checking /etc/docker/daemon.json..."
if [ -f /etc/docker/daemon.json ]; then
  cat /etc/docker/daemon.json
else
  echo "NOTE: /etc/docker/daemon.json not present. Recommended: enable log rotation & live-restore."
fi

echo "[3/4] Checking for privileged containers..."
PRIV=$(docker ps -q | xargs -r docker inspect --format '{{.Name}} privileged={{.HostConfig.Privileged}}' | grep 'privileged=true' || true)
if [ -n "${PRIV}" ]; then
  echo "WARNING: Privileged containers found:" >&2
  echo "${PRIV}" >&2
else
  echo "OK: No privileged containers running."
fi

echo "[4/4] Auditing published container ports..."
docker ps --format 'table {{.Names}}\t{{.Ports}}'
