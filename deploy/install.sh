#!/bin/sh
# Install or update the tracker as a systemd service. Run from the repo: sudo sh deploy/install.sh [port]
set -e
DIR=$(cd "$(dirname "$0")/.." && pwd)
PORT=${1:-8790}
RUN_AS=${SUDO_USER:-$(id -un)}
sed -e "s#@DIR@#$DIR#g" -e "s#@PORT@#$PORT#g" -e "s#@USER@#$RUN_AS#g" \
  "$DIR/deploy/gta6-tracker.service" > /etc/systemd/system/gta6-tracker.service
systemctl daemon-reload
systemctl enable gta6-tracker >/dev/null
systemctl restart gta6-tracker
sleep 1
curl -fsS "http://127.0.0.1:$PORT/api/state/main" >/dev/null && echo "OK: http://$(hostname -I | awk '{print $1}'):$PORT"
