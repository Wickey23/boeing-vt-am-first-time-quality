#!/usr/bin/env bash
set -euo pipefail
umask 077
# Single-user, local-only development runtime; not an internet-facing service.
password="${FREESHAPE_VNC_PASSWORD:-}"
if [[ ! "$password" =~ ^[A-Za-z0-9]{8}$ ]]; then
  echo "Set FREESHAPE_VNC_PASSWORD to exactly eight alphanumeric characters (VNC password limit)." >&2
  exit 2
fi
runtime="$(mktemp -d)"
export XDG_RUNTIME_DIR="$runtime"
export XAUTHORITY="$runtime/Xauthority"
touch "$XAUTHORITY"
xauth add "$DISPLAY" MIT-MAGIC-COOKIE-1 "$(python -c 'import secrets; print(secrets.token_hex(16))')"
x11vnc -storepasswd "$password" "$runtime/vnc-pass" >/dev/null
unset password FREESHAPE_VNC_PASSWORD
pids=()
cleanup(){ trap - EXIT; if (("${#pids[@]}")); then kill "${pids[@]}" 2>/dev/null || true; wait "${pids[@]}" 2>/dev/null || true; fi; rm -rf "$runtime"; }
trap cleanup EXIT
trap 'exit 143' TERM
trap 'exit 130' INT
Xvfb "$DISPLAY" -screen 0 1440x900x24 -nolisten tcp -auth "$XAUTHORITY" +extension GLX &
pids+=("$!")
for _ in $(seq 1 60); do xdpyinfo >/dev/null 2>&1 && break; sleep .5; done
xdpyinfo >/dev/null
python -m freeshape --self-test "$runtime/self-test.txt"
grep -qx OK "$runtime/self-test.txt"
fluxbox >"$runtime/fluxbox.log" 2>&1 &
pids+=("$!")
# Optional bundled non-sensitive demonstration document.
args=()
if [[ "${FREESHAPE_DEMO:-0}" == "1" ]]; then args+=(/opt/freeshape/examples/bracket.fshape); fi
python -m freeshape "${args[@]}" &
app_pid=$!
pids+=("$app_pid")
printf '%s\n' "$app_pid" >/tmp/freeshape-app.pid
x11vnc -display "$DISPLAY" -auth "$XAUTHORITY" -localhost -rfbport 5900 -rfbauth "$runtime/vnc-pass" -forever -shared -noxdamage -quiet &
pids+=("$!")
if [[ "${FREESHAPE_HOSTED:-0}" == "1" ]]; then
  websockify --web=/usr/share/novnc 127.0.0.1:6080 127.0.0.1:5900 &
  pids+=("$!")
  # Wait for the actual application and local noVNC endpoint before opening ingress.
  for _ in $(seq 1 120); do /usr/local/bin/health-freeshape && break; sleep 1; done
  /usr/local/bin/health-freeshape
  python /usr/local/bin/freeshape-gateway.py &
  pids+=("$!")
else
  websockify --web=/usr/share/novnc 0.0.0.0:6080 127.0.0.1:5900 &
  pids+=("$!")
fi
# The app and stream must remain alive together. Fail closed when one exits.
wait -n "${pids[@]}"
