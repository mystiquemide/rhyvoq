#!/usr/bin/env bash
# Launch backend + frontend + localtunnel fully detached so they survive the call.
cd /root/projects/rhyvoq
pkill -9 -f "dist/server.js" 2>/dev/null
pkill -9 -f "next/dist/bin/next" 2>/dev/null
pkill -9 -f "localtunnel" 2>/dev/null
sleep 2
rm -f data/rhyvoq-web.db /tmp/rhyvoq-*.log /tmp/rhyvoq-tunnel-url.txt

setsid bash -c '
  cd /root/projects/rhyvoq
  EXECUTION_MODE=manual DATABASE_PATH=/root/projects/rhyvoq/data/rhyvoq-web.db PORT=3000 HOST=127.0.0.1 \
    node --env-file-if-exists=.env dist/server.js > /tmp/rhyvoq-backend.log 2>&1 &
  for i in $(seq 1 30); do curl -s http://127.0.0.1:3000/health >/dev/null 2>&1 && break; sleep 0.5; done
  node /root/projects/rhyvoq/web/scripts/seed.mjs >> /tmp/rhyvoq-backend.log 2>&1

  cd /root/projects/rhyvoq/web
  BACKEND_URL=http://127.0.0.1:3000 node node_modules/next/dist/bin/next start -p 3001 > /tmp/rhyvoq-frontend.log 2>&1 &
  for i in $(seq 1 40); do [ "$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3001/ 2>/dev/null)" = "200" ] && break; sleep 0.5; done

  npx --yes localtunnel --port 3001 > /tmp/rhyvoq-tunnel.log 2>&1 &
  for i in $(seq 1 40); do
    url=$(grep -oE "https://[a-z0-9-]+\.loca\.lt" /tmp/rhyvoq-tunnel.log | head -1)
    [ -n "$url" ] && echo "$url" > /tmp/rhyvoq-tunnel-url.txt && break
    sleep 0.5
  done
' < /dev/null > /dev/null 2>&1 &
disown
echo "stack launching detached"
