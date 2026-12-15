#!/usr/bin/env bash
set -euo pipefail

# 1. Install system packages, Python venv, Node.js 22, and Caddy (auto-HTTPS)
sudo apt-get update && sudo DEBIAN_FRONTEND=noninteractive apt-get upgrade -y
sudo apt-get install -y git curl build-essential python3-pip python3-venv ufw caddy
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
sudo npm install -g pm2

# 2. Open firewall ports ONLY for SSH (22), HTTP (80), and HTTPS (443) — NEVER 3000/tcp
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw delete allow 3000/tcp 2>/dev/null || true
sudo ufw --force enable

# 2b. Write starter Caddy HTTPS reverse proxy (/etc/caddy/Caddyfile -> 127.0.0.1:3000)
sudo tee /etc/caddy/Caddyfile > /dev/null <<'EOF'
{$QUORUM_DOMAIN::80} {
    encode gzip zstd
    reverse_proxy 127.0.0.1:3000 {
        flush_interval -1
        header_up Host {host}
        header_up X-Real-IP {remote_host}
        header_up X-Forwarded-For {remote_host}
        header_up X-Forwarded-Proto {scheme}
        header_up Connection {>Connection}
        header_up Upgrade {>Upgrade}
    }
}
EOF
sudo systemctl enable --now caddy
sudo systemctl reload caddy || true

# 3. Prepare QUORUM directory & Python virtual environment
mkdir -p ~/quorum
cd ~/quorum
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip requests cryptography websockets fastapi uvicorn pydantic python-dotenv

# 4. Create 24/7 systemd service for live_trader.py (Auto-restarts if crashed, requires kalshi_private.pem)
KALSHI_PEM_PATH="/home/$USER/quorum/kalshi_private.pem"
sudo tee /etc/systemd/system/quorum-bot.service > /dev/null <<EOF
[Unit]
Description=QUORUM v3.4 Autonomous Kalshi Bot
After=network.target
ConditionPathExists=$KALSHI_PEM_PATH

[Service]
Type=simple
User=$USER
WorkingDirectory=/home/$USER/quorum
EnvironmentFile=-/home/$USER/quorum/.env
Environment=NODE_ENV=production
Environment=PYTHONUNBUFFERED=1
ExecStartPre=/usr/bin/test -s $KALSHI_PEM_PATH
ExecStart=/home/$USER/quorum/.venv/bin/python3 /home/$USER/quorum/live_trader.py
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

# 5. Create 60-second timer for $0.50 Hard Equity Floor Supervisor
sudo tee /etc/systemd/system/quorum-floor-guard.service > /dev/null <<EOF
[Unit]
Description=QUORUM $0.50 Equity Stop Floor Check

[Service]
Type=oneshot
User=$USER
WorkingDirectory=/home/$USER/quorum
EnvironmentFile=-/home/$USER/quorum/.env
Environment=NODE_ENV=production
Environment=PYTHONUNBUFFERED=1
ExecStart=/home/$USER/quorum/.venv/bin/python3 /home/$USER/quorum/supervisor_floor_check.py
EOF

sudo tee /etc/systemd/system/quorum-floor-guard.timer > /dev/null <<EOF
[Unit]
Description=Run QUORUM Floor Guard every 60 seconds

[Timer]
OnBootSec=30s
OnUnitActiveSec=60s
AccuracySec=1s

[Install]
WantedBy=timers.target
EOF

sudo systemctl daemon-reload

# 6. Pre-start verification for Kalshi private key before enabling quorum-bot.service
if [[ ! -s "$KALSHI_PEM_PATH" ]]; then
  echo "⚠️  Missing required Kalshi RSA private key at $KALSHI_PEM_PATH"
  echo "   Upload your key with chmod 600 before starting quorum-bot.service:"
  echo "     chmod 600 $KALSHI_PEM_PATH"
  echo "     sudo systemctl enable --now quorum-bot.service quorum-floor-guard.timer"
else
  chmod 600 "$KALSHI_PEM_PATH"
  sudo systemctl enable --now quorum-bot.service quorum-floor-guard.timer
fi

echo "✅ Server provisioned! Drop your QUORUM files into ~/quorum and run:"
echo "   PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm ci && npm run build && npm prune --omit=dev"
echo "   NODE_ENV=production pm2 start server.ts --interpreter npx --interpreter-args tsx --name quorum-web && pm2 save && pm2 startup"
echo "   Set QUORUM_DOMAIN or edit /etc/caddy/Caddyfile with your domain and run: sudo systemctl reload caddy"
