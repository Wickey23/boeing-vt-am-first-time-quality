"""Gateway authentication, origin enforcement and real RFB upgrade smoke test."""
import base64
import os
import socket
import urllib.error
import urllib.request

origin = os.environ["FREESHAPE_PUBLIC_ORIGIN"]
credential = base64.b64encode(("cad:" + os.environ["FREESHAPE_GATEWAY_PASSWORD"]).encode()).decode()
base = "http://127.0.0.1:6081"

def status(path, auth=False):
    req = urllib.request.Request(base + path, headers={"Authorization": "Basic " + credential} if auth else {})
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return r.status
    except urllib.error.HTTPError as e:
        return e.code

def upgrade(request_origin, auth):
    key = base64.b64encode(os.urandom(16)).decode()
    with socket.create_connection(("127.0.0.1", 6081), timeout=10) as s:
        s.sendall((
            "GET /websockify HTTP/1.1\r\nHost: 127.0.0.1:6081\r\n"
            "Upgrade: websocket\r\nConnection: Upgrade\r\n"
            f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n"
            f"Sec-WebSocket-Protocol: binary\r\nOrigin: {request_origin}\r\n"
            + (f"Authorization: Basic {credential}\r\n" if auth else "") + "\r\n"
        ).encode())
        with s.makefile("rb") as f:
            return int(f.readline().split()[1])

assert status("/healthz") == 204
assert status("/vnc.html") == 401
assert status("/vnc.html", True) == 200
assert upgrade(origin, False) == 401
assert upgrade("https://untrusted.example", True) == 403
assert upgrade(origin, True) == 101
print("Authenticated gateway: HTML protected; unauthorized and cross-origin WebSockets rejected; authorized upgrade passed.")
