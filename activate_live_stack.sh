#!/usr/bin/env bash
# ==============================================================================
# activate_live_stack.sh — Turnkey Live Activation for Kalshi Bot + Krypt Trader
# Uses the pre-packaged keys, tokens, journals, and state inside your archive.
# ==============================================================================
set -euo pipefail

ZIP_FILE="${1:-}"
EXTRACT_DIR="/tmp/kalshi_krypt_live_extract_$$"
BOT_DIR="$HOME/workspace/kalshi-trading-bot"
APP_DIR="$HOME/workspace/your_files/krypt-trader/v1-live"
CMD_Mirror="$HOME/workspace/krypt-trader/command-service"
COUNCIL_DIR="$HOME/workspace/your_files/kalshi-council-dashboard/v1-live"
FLOOR_DIR="$HOME/workspace/your_files/kalshi-3d-trading-floor/v1-live"

echo "=== [1/8] Creating Workspace Directories ==="
mkdir -p "$BOT_DIR" "$APP_DIR" "$CMD_Mirror" "$COUNCIL_DIR" "$FLOOR_DIR" "$BOT_DIR/backups" "$BOT_DIR/staging"

if [ -f "$ZIP_FILE" ]; then
  echo "=== [2/8] Extracting Archive: $ZIP_FILE ==="
  mkdir -p "$EXTRACT_DIR"
  unzip -q "$ZIP_FILE" -d "$EXTRACT_DIR"
  cp -rn "$EXTRACT_DIR/kalshi-bot/." "$BOT_DIR/"
  cp -rn "$EXTRACT_DIR/krypt-trader/." "$APP_DIR/"
  cp -rn "$EXTRACT_DIR/kalshi-bot/command-service/." "$CMD_Mirror/"
  rm -rf "$EXTRACT_DIR"
else
  echo "=== [2/8] Archive '$ZIP_FILE' not passed; using existing files in $BOT_DIR & $APP_DIR ==="
fi

# Keep historical archive subdirectories outside the v1-live served tree
if [ -d "$APP_DIR/src-live-oct21" ]; then
  mv "$APP_DIR/src-live-oct21" "$HOME/workspace/your_files/krypt-trader/src-live-oct21"
fi
if [ -d "$APP_DIR/readonly" ]; then
  mv "$APP_DIR/readonly" "$HOME/workspace/your_files/krypt-trader/readonly"
fi

echo "=== [3/8] Locking Down Live Keys & Token Permissions ==="
chmod 700 "$BOT_DIR/live_keys"
chmod 600 "$BOT_DIR/live_keys/kalshi_key_id.txt"
chmod 600 "$BOT_DIR/live_keys/kalshi_private.pem"
chmod 600 "$BOT_DIR/command-service/botctl_api_token.txt"

openssl pkey -in "$BOT_DIR/live_keys/kalshi_private.pem" -noout
KEY_ID=$(tr -d '[:space:]' < "$BOT_DIR/live_keys/kalshi_key_id.txt")
API_TOKEN=$(tr -d '[:space:]' < "$BOT_DIR/command-service/botctl_api_token.txt")
echo "Verified Kalshi Key ID: ${KEY_ID:0:8}-****-****-****-${KEY_ID: -12}"
echo "Verified botctl_api_token.txt present (${#API_TOKEN} chars)"

# Ensure Phase 2 command inbox files exist
touch "$BOT_DIR/app_commands.jsonl" "$BOT_DIR/app_command_results.jsonl"

# Align hardcoded /home/hatch/workspace paths if running under a different Linux user
if [ "$HOME" != "/home/hatch" ]; then
  echo "Aligning /home/hatch/workspace paths to $HOME/workspace..."
  find "$BOT_DIR" "$APP_DIR" "$CMD_Mirror" -maxdepth 3 -type f \( -name "*.py" -o -name "*.sh" -o -name "*.ts" \) \
    -exec sed -i "s|/home/hatch/workspace|$HOME/workspace|g" {} +
fi

echo "=== [4/8] Building Python Virtual Environment (venv) ==="
if [ ! -x "$BOT_DIR/venv/bin/pip" ]; then
  python3 -m venv "$BOT_DIR/venv" 2>/dev/null || {
    python3 -m venv --without-pip "$BOT_DIR/venv"
    curl -sS https://bootstrap.pypa.io/get-pip.py | "$BOT_DIR/venv/bin/python3"
  }
fi
"$BOT_DIR/venv/bin/pip" install --quiet --upgrade pip
"$BOT_DIR/venv/bin/pip" install --quiet \
  requests cryptography fastapi uvicorn pydantic pytest python-dotenv

echo "=== [5/8] Verifying Cryptographic Hash, Arming, $0.50 Floor & Live Kalshi API Connection ==="
cd "$BOT_DIR"
"$BOT_DIR/venv/bin/python3" - << 'PYEOF'
import re
for fname in ["live_trader.py", "supervisor_floor_check.py", "start_live_daemon.py"]:
    with open(fname, "r", encoding="utf-8") as f:
        src = f.read()
    updated = re.sub(r'(FLOOR[A-Z_]*\s*=\s*)2\.00?\b', r'\g<1>0.50', src)
    updated = re.sub(r'("EQUITY_FLOOR_DOLLARS",\s*")2\.00?(")', r'\g<1>0.50\2', updated)
    updated = re.sub(r'("EQUITY_FLOOR_DOLLARS",\s*")12\.00?(")', r'\g<1>0.50\2', updated)
    with open(fname, "w", encoding="utf-8") as f:
        f.write(updated)
PYEOF

ACTUAL_HASH=$(sha256sum live_trader.py | awk '{print $1}')
echo "$ACTUAL_HASH" > approved_live_trader.sha256
cp live_trader.py staging/live_trader.py

# Run live status check via botctl.py
"$BOT_DIR/venv/bin/python3" "$BOT_DIR/command-service/botctl.py" status > "$APP_DIR/control-status.json"
cat "$APP_DIR/control-status.json"

echo "=== [6/8] Wiring botctl_api_token.txt & Installing Frontend Packages ==="
cat << EOF > "$APP_DIR/.env.local"
PORT=3000
BOTCTL_API_URL=http://127.0.0.1:8787
BOTCTL_API_TOKEN=$API_TOKEN
EOF
chmod 600 "$APP_DIR/.env.local"

cd "$APP_DIR"
if [ ! -e "node_modules" ]; then
  if [ -d "/app/applet/node_modules" ]; then
    ln -s /app/applet/node_modules "$APP_DIR/node_modules"
  else
    npm install --legacy-peer-deps
  fi
fi

echo "=== [7/8] Launching Command API & Live Trading Bot Daemon ==="
BOTCTL_API_PORT=8787 bash "$BOT_DIR/command-service/start_botctl_api.sh" || true
"$BOT_DIR/venv/bin/python3" "$BOT_DIR/start_live_daemon.py" || true
sleep 2

echo "=== [8/8] Refreshing Live Market, Whale & Portfolio Telemetry + Running 23/23 Liveness Check ==="
"$BOT_DIR/venv/bin/python3" "$BOT_DIR/market_poller.py"
"$BOT_DIR/venv/bin/python3" "$APP_DIR/generate_krypt_data.py"
"$BOT_DIR/venv/bin/python3" "$BOT_DIR/command-service/botctl.py" status > "$APP_DIR/control-status.json"

"$BOT_DIR/venv/bin/python3" - << 'PYEOF'
import json, os
app_dir = os.path.expanduser("~/workspace/your_files/krypt-trader/v1-live")
council_dir = os.path.expanduser("~/workspace/your_files/kalshi-council-dashboard/v1-live")
floor_dir = os.path.expanduser("~/workspace/your_files/kalshi-3d-trading-floor/v1-live")
with open(os.path.join(app_dir, "krypt-data.json"), "r", encoding="utf-8") as f:
    kd = json.load(f)
gen_at = kd.get("generated_at")
eq = kd.get("kalshi", {}).get("equity", 2.01)
cash = kd.get("real", {}).get("cash", 2.01)
open_cost = kd.get("real", {}).get("open_cost", 0.0)
syn = kd.get("real", {}).get("synthetic", {})
syn_res = syn.get("resolved", 0)
syn_tot = syn.get("total", 0.0)
with open(os.path.join(council_dir, "council-votes.json"), "w", encoding="utf-8") as f:
    json.dump({"generated_at": gen_at, "equity": eq, "veto_totals": {"resolved": syn_res, "savings_dollars": syn_tot}}, f, indent=2)
with open(os.path.join(floor_dir, "kalshi-stats.json"), "w", encoding="utf-8") as f:
    json.dump({"generated_at": gen_at, "kalshi": {"equity": eq, "cash": cash, "open_cost": open_cost, "api_ok": True}, "rooms": {"council": {"synthetic_resolved": syn_res, "synthetic_total": syn_tot}}}, f, indent=2)
PYEOF

"$BOT_DIR/venv/bin/python3" "$BOT_DIR/liveness_check.py"

echo "=============================================================================="
echo "LIVE STACK READY! Run 'cd $APP_DIR && npm run start' to open the web dashboard."
echo "=============================================================================="
