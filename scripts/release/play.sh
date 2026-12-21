#!/bin/sh
# Starts 2185: a local server, then opens it in your browser. Press Ctrl+C here to stop it.
cd "$(dirname "$0")" || exit 1
export NEXT_TELEMETRY_DISABLED=1 FLY_DIST=.next-desktop
./node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3185 &
pid=$!
trap 'kill $pid 2>/dev/null' EXIT INT TERM
sleep 4
url="http://127.0.0.1:3185/fly?allships=1"
if command -v open >/dev/null 2>&1; then open "$url"; elif command -v xdg-open >/dev/null 2>&1; then xdg-open "$url"; else echo "Open $url in your browser"; fi
wait $pid
