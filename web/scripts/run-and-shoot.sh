#!/usr/bin/env bash
set -u
cd /root/projects/rhyvoq

pkill -9 -f "dist/server.js" 2>/dev/null
pkill -9 -f "next/dist/bin/next" 2>/dev/null
sleep 2
rm -f data/rhyvoq-web.db

EXECUTION_MODE=manual DATABASE_PATH=/root/projects/rhyvoq/data/rhyvoq-web.db PORT=3000 HOST=127.0.0.1 \
  node --env-file-if-exists=.env dist/server.js > /tmp/rhyvoq-backend.log 2>&1 &
BPID=$!

for i in $(seq 1 20); do
  curl -s http://127.0.0.1:3000/health >/dev/null 2>&1 && break
  sleep 0.5
done
echo "backend: $(curl -s http://127.0.0.1:3000/health | head -c 60)"

node /root/projects/rhyvoq/web/scripts/seed.mjs

cd /root/projects/rhyvoq/web
BACKEND_URL=http://127.0.0.1:3000 node node_modules/next/dist/bin/next start -p 3001 > /tmp/rhyvoq-frontend.log 2>&1 &
FPID=$!

for i in $(seq 1 40); do
  code=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3001/ 2>/dev/null)
  [ "$code" = "200" ] && break
  sleep 0.5
done
echo "frontend: HTTP $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3001/)"

node /root/projects/rhyvoq/web/scripts/shoot.mjs
RC=$?

kill $FPID 2>/dev/null
kill $BPID 2>/dev/null
echo "orchestrator exit $RC"
exit $RC
