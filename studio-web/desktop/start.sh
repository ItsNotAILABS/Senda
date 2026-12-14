#!/bin/sh
set -eu
cd "$(dirname "$0")"
command -v npm >/dev/null || { echo 'Install Node.js 22+ first'; exit 1; }
if [ ! -d node_modules/electron/dist ]; then npm install --no-audit --no-fund; fi
npm start
