#!/usr/bin/env bash
set -euo pipefail
pid="$(cat /tmp/freeshape-app.pid)"
kill -0 "$pid"
# xdotool uses the cookie file created by the session; recover its path from the
# app environment without exposing the VNC password.
export XAUTHORITY="$(tr '\0' '\n' <"/proc/$pid/environ" | sed -n 's/^XAUTHORITY=//p' | head -n 1)"
test -n "$XAUTHORITY"
xdotool search --onlyvisible --pid "$pid" >/dev/null
curl --fail --silent --max-time 3 http://127.0.0.1:6080/vnc.html >/dev/null
