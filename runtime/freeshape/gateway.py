"""Single-user HTTPS ingress behind an approved TLS-terminating provider.
No session sharing or public access. The VNC backend binds loopback in hosted mode.
"""
import os
import re
import subprocess
from pathlib import Path

root = Path(os.environ["XDG_RUNTIME_DIR"])
origin = os.environ.get("FREESHAPE_PUBLIC_ORIGIN", "")
password = os.environ.get("FREESHAPE_GATEWAY_PASSWORD", "")
port = os.environ.get("PORT", "8080")
if not re.fullmatch(r"https://[A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?(?::[0-9]{1,5})?", origin):
    raise SystemExit("Set FREESHAPE_PUBLIC_ORIGIN to the exact external HTTPS origin.")
if not re.fullmatch(r"[!-~]{24,72}", password):
    raise SystemExit("Set FREESHAPE_GATEWAY_PASSWORD to 24–72 printable non-space ASCII characters.")
if not port.isdecimal() or not 1024 <= int(port) <= 65535 or int(port) in (5900, 6080):
    raise SystemExit("Invalid gateway port.")
auth = root / "gateway.htpasswd"
subprocess.run(["htpasswd", "-Bci", str(auth), "cad"], input=password + "\n", text=True, check=True, stdout=subprocess.DEVNULL)
auth.chmod(0o600)
os.environ.pop("FREESHAPE_GATEWAY_PASSWORD", None)
for name in ("client", "proxy", "fastcgi", "uwsgi", "scgi"):
    (root / name).mkdir(exist_ok=True)
config = root / "nginx.conf"
config.write_text(f"""
worker_processes 1;
pid {root}/nginx.pid;
error_log stderr warn;
events {{ worker_connections 64; }}
http {{
  access_log off;
  client_body_temp_path {root}/client;
  proxy_temp_path {root}/proxy;
  fastcgi_temp_path {root}/fastcgi;
  uwsgi_temp_path {root}/uwsgi;
  scgi_temp_path {root}/scgi;
  map $http_origin $origin_ok {{
    default 0;
    "{origin}" 1;
  }}
  server {{
    listen 0.0.0.0:{int(port)};
    server_name _;
    auth_basic "Private FreeShape CAD";
    auth_basic_user_file {auth};
    add_header X-Frame-Options DENY always;
    add_header X-Content-Type-Options nosniff always;
    add_header Referrer-Policy no-referrer always;
    add_header Cache-Control no-store always;
    location = /healthz {{
      auth_basic off;
      return 204;
    }}
    location = /websockify {{
      if ($origin_ok = 0) {{ return 403; }}
      proxy_pass http://127.0.0.1:6080;
      proxy_http_version 1.1;
      proxy_set_header Upgrade $http_upgrade;
      proxy_set_header Connection "upgrade";
      proxy_set_header Authorization "";
      proxy_read_timeout 3600s;
      proxy_send_timeout 3600s;
      proxy_buffering off;
    }}
    location / {{
      proxy_pass http://127.0.0.1:6080;
      proxy_set_header Authorization "";
    }}
  }}
}}
""", encoding="utf-8")
os.execvp("nginx", ["nginx", "-c", str(config), "-g", "daemon off;"])
