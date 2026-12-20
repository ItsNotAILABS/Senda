#!/bin/sh
cd /workspace
if ! curl -sf -o /dev/null --max-time 1 http://127.0.0.1:8766/health; then
  ( while true; do PYTHONPATH=/workspace/py python3 -m senda_clock >> /tmp/senda-clock.log 2>&1; sleep 2; done ) &
fi
if curl -sf -o /dev/null --max-time 2 http://127.0.0.1:8080/; then
  exit 0
fi
npm run dev > /tmp/senda-dev.log 2>&1 &
exit 0
