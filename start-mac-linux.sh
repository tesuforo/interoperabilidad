#!/usr/bin/env sh
cd "$(dirname "$0")"
node server.js &
PID=$!
sleep 2
if command -v open >/dev/null 2>&1; then open http://localhost:3001; elif command -v xdg-open >/dev/null 2>&1; then xdg-open http://localhost:3001; fi
wait $PID
