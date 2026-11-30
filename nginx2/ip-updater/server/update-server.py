#!/usr/bin/env python3
"""
Lightweight Webhook Receiver Daemon for NGINX2 Edge Proxy
Automatically updates office server upstream IP when the office dynamic IP changes.
Zero external pip dependencies (Standard Python 3 only).
"""

import http.server
import json
import logging
import os
import re
import socketserver
import subprocess
import sys

# Default Configurations (can be overridden via environment variables)
CONFIG_FILE = os.getenv("CONFIG_FILE", "/etc/nginx/update-office-ip.env")

# Load environment file if present
if os.path.exists(CONFIG_FILE):
    with open(CONFIG_FILE, "r") as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, val = line.split("=", 1)
                os.environ.setdefault(key.strip(), val.strip().strip('"').strip("'"))

BIND_HOST = os.getenv("BIND_HOST", "0.0.0.0")
PORT = int(os.getenv("PORT", "8090"))
AUTH_TOKEN = os.getenv("AUTH_TOKEN", "CHANGE_ME_TO_A_SECURE_RANDOM_SECRET_TOKEN")
UPSTREAM_CONF_PATH = os.getenv("UPSTREAM_CONF_PATH", "/etc/nginx/conf.d/office-upstream.conf")
UPSTREAM_443 = os.getenv("UPSTREAM_443_PATH", "/etc/nginx/upstream-office-443.conf")
UPSTREAM_80 = os.getenv("UPSTREAM_80_PATH", "/etc/nginx/upstream-office-80.conf")
LOG_PATH = os.getenv("LOG_PATH", "/var/log/nginx/office-ip-updater.log")


# Setup Logging
os.makedirs(os.path.dirname(LOG_PATH), exist_ok=True)
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    handlers=[
        logging.FileHandler(LOG_PATH),
        logging.StreamHandler(sys.stdout),
    ],
)

IP_REGEX = re.compile(r"^((25[0-5]|(2[0-4]|1\d|[1-9]|)\d)\.?\b){4}$")


def is_valid_ipv4(ip: str) -> bool:
    if not ip or not isinstance(ip, str):
        return False
    return bool(IP_REGEX.match(ip))


def get_current_ip() -> str:
    """Read the current configured IP from upstream file."""
    for filepath in (UPSTREAM_CONF_PATH, UPSTREAM_443):
        if os.path.exists(filepath):
            try:
                with open(filepath, "r") as f:
                    content = f.read()
                    match = re.search(r"server\s+([0-9\.]+):(443|80)", content)
                    if match:
                        return match.group(1)
            except Exception as e:
                logging.error(f"Failed to read current upstream IP from {filepath}: {e}")
    return ""


def apply_new_ip(new_ip: str) -> tuple[bool, str]:
    """Atomically write new IP and reload NGINX if syntax test passes."""
    current_ip = get_current_ip()
    if current_ip == new_ip:
        logging.info(f"IP {new_ip} is already active. No update needed.")
        return True, "IP is already active, no change needed."

    # Backup existing contents in memory
    backups = {}
    for p in (UPSTREAM_CONF_PATH, UPSTREAM_443, UPSTREAM_80):
        if os.path.exists(p):
            with open(p, "r") as f:
                backups[p] = f.read()

    try:
        # 1. Update /etc/nginx/conf.d/office-upstream.conf if it or its dir exists
        if os.path.exists(os.path.dirname(UPSTREAM_CONF_PATH)):
            conf_content = (
                f"# Automatically updated by office-ip-updater\n"
                f"upstream office_backend_http {{\n    server {new_ip}:80;\n    keepalive 32;\n}}\n\n"
                f"upstream office_backend_https {{\n    server {new_ip}:443;\n    keepalive 32;\n}}\n"
            )
            with open(f"{UPSTREAM_CONF_PATH}.tmp", "w") as f:
                f.write(conf_content)
            os.replace(f"{UPSTREAM_CONF_PATH}.tmp", UPSTREAM_CONF_PATH)

        # 2. Also update standalone stream files if they exist
        if os.path.exists(UPSTREAM_443) or not os.path.exists(UPSTREAM_CONF_PATH):
            with open(f"{UPSTREAM_443}.tmp", "w") as f:
                f.write(f"upstream office_server_443 {{\n    server {new_ip}:443;\n}}\n")
            os.replace(f"{UPSTREAM_443}.tmp", UPSTREAM_443)

        if os.path.exists(UPSTREAM_80) or not os.path.exists(UPSTREAM_CONF_PATH):
            with open(f"{UPSTREAM_80}.tmp", "w") as f:
                f.write(f"upstream office_server_80 {{\n    server {new_ip}:80;\n}}\n")
            os.replace(f"{UPSTREAM_80}.tmp", UPSTREAM_80)

        # Test NGINX syntax
        test_result = subprocess.run(["nginx", "-t"], capture_output=True, text=True)
        if test_result.returncode != 0:
            logging.error(f"nginx -t failed with new IP {new_ip}: {test_result.stderr}")
            # Revert all files
            for p, content in backups.items():
                with open(p, "w") as f:
                    f.write(content)
            return False, f"NGINX syntax validation failed: {test_result.stderr}"

        # Reload NGINX
        reload_result = subprocess.run(
            ["systemctl", "reload", "nginx"], capture_output=True, text=True
        )
        if reload_result.returncode != 0:
            logging.error(f"systemctl reload nginx failed: {reload_result.stderr}")
            return False, f"systemctl reload failed: {reload_result.stderr}"

        logging.info(f"SUCCESS: Office IP updated from '{current_ip}' to '{new_ip}' and NGINX reloaded.")
        return True, f"Office IP successfully updated to {new_ip}"

    except Exception as e:
        logging.error(f"Exception during IP apply: {e}")
        # Clean any temp files
        for p in (UPSTREAM_CONF_PATH, UPSTREAM_443, UPSTREAM_80):
            tmp = f"{p}.tmp"
            if os.path.exists(tmp):
                os.remove(tmp)
        return False, str(e)


class UpdateIPHandler(http.server.BaseHTTPRequestHandler):
    def send_json(self, status_code: int, data: dict):
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps(data).encode("utf-8"))

    def do_GET(self):
        # Health check
        if self.path in ("/", "/health"):
            current_ip = get_current_ip()
            self.send_json(200, {
                "status": "healthy",
                "service": "nginx2-office-ip-updater",
                "current_office_ip": current_ip
            })
        else:
            self.send_json(404, {"error": "Not Found"})

    def do_POST(self):
        if self.path != "/update-ip":
            self.send_json(404, {"error": "Endpoint not found"})
            return

        # Check authorization
        auth_header = self.headers.get("Authorization", "")
        expected = f"Bearer {AUTH_TOKEN}"
        if not auth_header or auth_header != expected:
            logging.warning(f"Unauthorized update attempt from {self.client_address[0]}")
            self.send_json(401, {"error": "Unauthorized: Invalid or missing Bearer token"})
            return

        # Parse request body
        try:
            content_length = int(self.headers.get("Content-Length", 0))
            body_bytes = self.rfile.read(content_length)
            body_str = body_bytes.decode("utf-8") if body_bytes else "{}"
            
            data = {}
            if body_str.strip().startswith("{"):
                data = json.loads(body_str)
            else:
                # Support form data: ip=x.x.x.x
                for part in body_str.split("&"):
                    if "=" in part:
                        k, v = part.split("=", 1)
                        data[k.strip()] = v.strip()
        except Exception as e:
            self.send_json(400, {"error": f"Invalid request payload: {e}"})
            return

        # Determine new IP: either from payload or from client's public IP
        new_ip = data.get("ip", "").strip()
        if not new_ip:
            new_ip = self.client_address[0]

        if not is_valid_ipv4(new_ip):
            logging.warning(f"Invalid IP address received: '{new_ip}'")
            self.send_json(400, {"error": f"Invalid IPv4 format: '{new_ip}'"})
            return

        success, msg = apply_new_ip(new_ip)
        if success:
            self.send_json(200, {
                "status": "success",
                "message": msg,
                "active_office_ip": new_ip
            })
        else:
            self.send_json(500, {
                "status": "error",
                "message": msg
            })

    def log_message(self, format, *args):
        # Override standard BaseHTTPRequestHandler logging to route through logging module
        logging.debug(f"{self.client_address[0]} - {format % args}")


def run():
    logging.info(f"Starting NGINX2 Office IP Updater on {BIND_HOST}:{PORT}")
    logging.info(f"Current active office IP: {get_current_ip()}")
    
    server = socketserver.TCPServer((BIND_HOST, PORT), UpdateIPHandler)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
        logging.info("Server stopped.")


if __name__ == "__main__":
    run()
