"""Check noVNC's actual WebSocket proxy reaches an RFB server, not just HTML."""
import base64
import hashlib
import os
import socket
import struct

with socket.create_connection(("127.0.0.1", 6080), timeout=10) as s:
    key = base64.b64encode(os.urandom(16)).decode()
    s.sendall((
        "GET /websockify HTTP/1.1\r\nHost: 127.0.0.1:6080\r\n"
        "Upgrade: websocket\r\nConnection: Upgrade\r\n"
        f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n"
        "Sec-WebSocket-Protocol: binary\r\nOrigin: http://127.0.0.1:6080\r\n\r\n"
    ).encode())
    f = s.makefile("rb")
    status = f.readline()
    assert b" 101 " in status, status
    headers = {}
    while True:
        line = f.readline()
        if line == b"\r\n":
            break
        name, val = line.decode().split(":", 1)
        headers[name.lower()] = val.strip()
    expected = base64.b64encode(hashlib.sha1((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode()).digest()).decode()
    assert headers.get("sec-websocket-accept") == expected
    data = bytearray()
    while len(data) < 12:
        a, b = f.read(2)
        assert a & 15 in (0, 2), "Expected binary RFB data"
        assert not b & 128, "Unexpected masked server frame"
        n = b & 127
        if n == 126:
            n = struct.unpack("!H", f.read(2))[0]
        elif n == 127:
            n = struct.unpack("!Q", f.read(8))[0]
        assert n <= 65536
        data.extend(f.read(n))
    assert data.startswith(b"RFB "), data[:12]
    print("Browser WebSocket proxy reached VNC server:", data[:12].decode().strip())
