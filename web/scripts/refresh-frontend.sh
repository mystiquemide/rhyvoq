#!/usr/bin/env bash
# Rebuild the frontend and restart only the Next process on :3001.
# Backend (:3000) and the cloudflared tunnel stay up.
set -u
cd /root/projects/rhyvoq/web

echo "building..."
pnpm build > /tmp/rhyvoq-build.log 2>&1
if [ $? -ne 0 ]; then echo "BUILD FAILED"; tail -20 /tmp/rhyvoq-build.log; exit 1; fi
echo "build ok"

pkill -9 -f "next/dist/bin/next" 2>/dev/null
pkill -9 -f "next-server" 2>/dev/null
fuser -k 3001/tcp 2>/dev/null
sleep 2

setsid bash -c 'cd /root/projects/rhyvoq/web; BACKEND_URL=http://127.0.0.1:3000 node node_modules/next/dist/bin/next start -p 3001 > /tmp/rhyvoq-frontend.log 2>&1' < /dev/null > /dev/null 2>&1 &
disown

for i in $(seq 1 40); do
  [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3001/ 2>/dev/null)" = "200" ] && break
  sleep 0.5
done
echo "frontend: HTTP $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3001/)"

node /root/projects/rhyvoq/web/scripts/shoot.mjs
echo "refresh done"
