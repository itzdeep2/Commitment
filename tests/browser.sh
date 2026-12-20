#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
ffmpeg -loglevel error -f lavfi -i color=blue:s=320x180:d=1 -c:v libvpx -y tests/sample.webm
node tests/local.mjs &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; rm -f tests/sample.webm' EXIT
sleep 1
kill -0 "$pid"
python3 tests/browser.py
