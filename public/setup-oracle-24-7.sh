#!/usr/bin/env bash
set -euo pipefail

# 1. Install system packages, Python venv, Node.js 22, and Caddy (auto-HTTPS)
sudo apt-get update && sudo apt-get upgrade -y
sudo apt-get install -y git curl build-essential python3-pip python3-venv ufw caddy
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
sudo npm install -g pm2

# 2. Open firewall ports for SSH (22), HTTP (80), and HTTPS (443) — route external traffic through Caddy -> 127.0.0.1:3000
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable

# 3. Prepare QUORUM directory & Python virtual environment
mkdir -p ~/quorum
cd ~/quorum
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip requests cryptography websockets fastapi uvicorn pydantic python-dotenv

# 4. Create 24/7 systemd service for live_trader.py (Auto-restarts if crashed)
sudo tee /etc/systemd/system/quorum-bot.service > /dev/null <<EOF
[Unit]
Description=QUORUM v3.4 Autonomous Kalshi Bot
After=network.target

[Service]
Type=simple
User=$USER
WorkingDirectory=/home/$USER/quorum
ExecStart=/home/$USER/quorum/.venv/bin/python3 /home/$USER/quorum/live_trader.py
Restart=always
RestartSec=5
Environment=PYTHONUNBUFFERED=1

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
echo "✅ Server provisioned! Drop your QUORUM files into ~/quorum and run:"
echo "   npm install && npm run build"
echo "   NODE_ENV=production pm2 start server.ts --interpreter npx --interpreter-args tsx --name quorum-web"
echo "   pm2 save && pm2 startup"
echo "   sudo systemctl enable --now quorum-bot.service quorum-floor-guard.timer"
