#!/bin/sh
cd /workspace
# The candle sampler stays off this machine's open ports. A second HTTP
# server was being opened by the preview instead of the desk.
(
  if ! curl -sf -o /dev/null --max-time 1 http://127.0.0.1:8094/health; then
    if [ ! -x /tmp/senda-host ]; then
      (cd /workspace/go/host && go build -o /tmp/senda-host .) >> /tmp/senda-host.log 2>&1 || exit 0
    fi
    /tmp/senda-host >> /tmp/senda-host.log 2>&1 &
  fi
  if [ ! -x /tmp/senda-wire ]; then
    (cd /workspace/go/sendawire && go build -o /tmp/senda-wire .) >> /tmp/senda-wire.log 2>&1 || exit 0
  fi
) >/dev/null 2>&1 &
if curl -sf -o /dev/null --max-time 2 http://127.0.0.1:8080/; then
  exit 0
fi
npm run dev > /tmp/senda-dev.log 2>&1 &
exit 0