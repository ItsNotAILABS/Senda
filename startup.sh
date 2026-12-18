#!/bin/sh
cd /workspace
# The candle sampler stays off this machine's open ports. A second HTTP
# server was being opened by the preview instead of the desk.
if curl -sf -o /dev/null --max-time 2 http://127.0.0.1:8080/; then
  exit 0
fi
npm run dev > /tmp/senda-dev.log 2>&1 &
exit 0
