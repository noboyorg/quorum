#!/usr/bin/env bash
set -euo pipefail

# 1. Install system packages, Python venv, Node.js 22, and Caddy (auto-HTTPS)
sudo apt-get update && sudo DEBIAN_FRONTEND=noninteractive apt-get upgrade -y
sudo apt-get install -y git curl build-essential python3-pip python3-venv ufw caddy
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
sudo npm install -g pm2

# 2. Open firewall ports ONLY for SSH (22), HTTP (80), and HTTPS (443) — keep Express port 3000 private behind Caddy
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw delete allow 3000/tcp 2>/dev/null || true
sudo ufw --force enable

# 2b. Write starter Caddy HTTPS reverse proxy (/etc/caddy/Caddyfile -> 127.0.0.1:3000)
# Set QUORUM_DOMAIN (e.g. "quorum.yourdomain.com") in /etc/environment or replace ":80" below for automatic Let's Encrypt HTTPS.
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

# 3. Prepare Krypt Trader directory & Python virtual environment
mkdir -p ~/krypt-trader
cd ~/krypt-trader
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip requests cryptography websockets fastapi uvicorn pydantic python-dotenv

# 4. Create 24/7 systemd service for live_trader.py (Auto-restarts if crashed, requires kalshi_private.pem)
KALSHI_PEM_PATH="/home/$USER/krypt-trader/kalshi_private.pem"
sudo tee /etc/systemd/system/krypt-bot.service > /dev/null <<EOF
[Unit]
Description=Quorum Autonomous Kalshi Bot
After=network.target
ConditionPathExists=$KALSHI_PEM_PATH

[Service]
Type=simple
User=$USER
WorkingDirectory=/home/$USER/krypt-trader
EnvironmentFile=-/home/$USER/krypt-trader/.env
Environment=NODE_ENV=production
Environment=PYTHONUNBUFFERED=1
ExecStartPre=/usr/bin/test -s $KALSHI_PEM_PATH
ExecStart=/home/$USER/krypt-trader/.venv/bin/python3 /home/$USER/krypt-trader/live_trader.py
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

# 5. Create 60-second timer for $0.50 Hard Equity Floor Supervisor
sudo tee /etc/systemd/system/krypt-floor-guard.service > /dev/null <<EOF
[Unit]
Description=Quorum $0.50 Equity Stop Floor Check

[Service]
Type=oneshot
User=$USER
WorkingDirectory=/home/$USER/krypt-trader
EnvironmentFile=-/home/$USER/krypt-trader/.env
Environment=NODE_ENV=production
Environment=PYTHONUNBUFFERED=1
ExecStart=/home/$USER/krypt-trader/.venv/bin/python3 /home/$USER/krypt-trader/supervisor_floor_check.py
EOF

sudo tee /etc/systemd/system/krypt-floor-guard.timer > /dev/null <<EOF
[Unit]
Description=Run Quorum Floor Guard every 60 seconds

[Timer]
OnBootSec=30s
OnUnitActiveSec=60s
AccuracySec=1s

[Install]
WantedBy=timers.target
EOF

sudo systemctl daemon-reload

# 6. Pre-start verification for Kalshi private key before enabling krypt-bot.service
if [[ ! -s "$KALSHI_PEM_PATH" ]]; then
  echo "⚠️  Missing required Kalshi RSA private key at $KALSHI_PEM_PATH"
  echo "   Upload your key with chmod 600 before starting krypt-bot.service:"
  echo "     chmod 600 $KALSHI_PEM_PATH"
  echo "     sudo systemctl enable --now krypt-bot.service krypt-floor-guard.timer"
else
  chmod 600 "$KALSHI_PEM_PATH"
  sudo systemctl enable --now krypt-bot.service krypt-floor-guard.timer
fi

echo "✅ Server provisioned! Drop your Quorum files into ~/krypt-trader and run:"
echo "   npm ci && npm run build"
echo "   NODE_ENV=production pm2 start server.ts --interpreter npx --interpreter-args tsx --name krypt-web --update-env"
echo "   pm2 save && pm2 startup"
echo "   Set QUORUM_DOMAIN or edit /etc/caddy/Caddyfile with your domain and run: sudo systemctl reload caddy"
