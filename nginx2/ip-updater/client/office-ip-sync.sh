#!/usr/bin/env bash
# =============================================================================
# Office IP Sync Client (Runs on Office Server: spit)
# Detects router public IP changes and notifies the VPS NGINX2 edge proxy.
# =============================================================================

set -e

CONFIG_FILE="/etc/spspl/office-ip-sync.env"
if [ -f "$CONFIG_FILE" ]; then
    # shellcheck disable=SC1090
    source "$CONFIG_FILE"
fi

VPS_WEBHOOK_URL="${VPS_WEBHOOK_URL:-http://YOUR_VPS_IP:8090/update-ip}"
AUTH_TOKEN="${AUTH_TOKEN:-CHANGE_THIS_TO_A_SECURE_TOKEN_SECRET_12345}"
CACHE_FILE="${CACHE_FILE:-/var/run/spspl/last_office_ip}"
LOG_FILE="${LOG_FILE:-/var/log/spspl/office-ip-sync.log}"

mkdir -p "$(dirname "$CACHE_FILE")"
mkdir -p "$(dirname "$LOG_FILE")"

log() {
    echo "$(date '+%Y-%m-%d %H:%M:%S') - $1" | tee -a "$LOG_FILE"
}

# 1. Fetch public IP with multiple redundant providers
get_public_ip() {
    local ip
    ip=$(curl -s --max-time 5 https://api.ipify.org 2>/dev/null) || \
    ip=$(curl -s --max-time 5 https://ifconfig.me 2>/dev/null) || \
    ip=$(curl -s --max-time 5 https://icanhazip.com 2>/dev/null) || \
    ip=$(curl -s --max-time 5 https://checkip.amazonaws.com 2>/dev/null) || true
    echo "$ip" | tr -d '[:space:]'
}

CURRENT_IP=$(get_public_ip)

# Validate that the fetched string is an IPv4 address
if ! [[ "$CURRENT_IP" =~ ^[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}$ ]]; then
    log "ERROR: Failed to obtain a valid public IPv4 address. Got: '$CURRENT_IP'"
    exit 1
fi

LAST_IP=""
if [ -f "$CACHE_FILE" ]; then
    LAST_IP=$(cat "$CACHE_FILE" | tr -d '[:space:]')
fi

FORCE_UPDATE=0
if [ "$1" == "--force" ]; then
    FORCE_UPDATE=1
fi

# 2. Check if IP changed
if [ "$CURRENT_IP" == "$LAST_IP" ] && [ "$FORCE_UPDATE" -eq 0 ]; then
    # IP is identical, nothing to do
    exit 0
fi

log "IP change detected! Old: '${LAST_IP:-none}', New: '$CURRENT_IP'. Sending update to VPS..."

# 3. Post to VPS Webhook
RESPONSE=$(curl -s -w "\nHTTP_STATUS:%{http_code}" --max-time 10 \
    -X POST "$VPS_WEBHOOK_URL" \
    -H "Authorization: Bearer $AUTH_TOKEN" \
    -H "Content-Type: application/json" \
    -d "{\"ip\": \"$CURRENT_IP\"}")

HTTP_STATUS=$(echo "$RESPONSE" | grep "HTTP_STATUS:" | cut -d':' -f2)
BODY=$(echo "$RESPONSE" | grep -v "HTTP_STATUS:")

if [ "$HTTP_STATUS" == "200" ]; then
    log "SUCCESS: VPS updated successfully. Response: $BODY"
    echo "$CURRENT_IP" > "$CACHE_FILE"
else
    log "ERROR: VPS update failed (HTTP $HTTP_STATUS). Response: $BODY"
    exit 1
fi
