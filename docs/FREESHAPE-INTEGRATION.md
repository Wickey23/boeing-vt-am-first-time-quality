# FreeShape integration (independent full upstream application)
Pinned source: https://github.com/richiewillmott/FreeShape/tree/dfa6ff88e3ff24eb82bc81364c92de28992dbc27 (2.7.0). The git submodule external/FreeShape references the complete upstream tree, including UI, modeling kernel, examples, tests, documentation, license and third-party notices. Do not copy GPL implementation into ORIENTAI without a licensing review. FreeShape is GPL-3.0-or-later, copyright Richard Willmott; ORIENTAI has no repository license metadata. This branch maintains independent applications communicating through ordinary STL files, not linked implementation code. This separation is not a legal determination. Obtain sponsor/university approval before redistributing or combining code.

## Run the full application locally
From the ORIENTAI repository root:
```sh
git submodule update --init external/FreeShape
cd external/FreeShape
python -m venv .venv
# Linux/macOS: source .venv/bin/activate
# Windows PowerShell: .venv\Scripts\Activate.ps1
python -m pip install .
python -m freeshape
```
Python >=3.10, desktop display/OpenGL and upstream dependencies required. Alternatively install an upstream release. This is the real Qt/PySide6 desktop application. The browser route /cad/freeshape provides the STL handoff; it does not execute Python or the desktop GUI, and Vercel does not host a persistent native desktop session. No proprietary Boeing models are sent to a remote service by this bridge. Existing CAD routes remain available.

## Qualification
Run upstream test suite with its documented environment; verify save/reopen, constrained sketches, rebuild, Boolean, assemblies and STEP/STL export on target OS. Independently validate STL and dimensional units in ORIENTAI. No claim of full Onshape parity or certified aerospace geometry. For a future browser version, evaluate an isolated desktop streaming service or a web-native client to a separately deployed CAD service. No service deployment or dependency install is performed by this commit.

## Local browser runtime prototype
This is an independent single-user Linux desktop container running the pinned upstream app unchanged. Xvfb + Mesa provide its virtual display, x11vnc exposes the display only inside the container, and noVNC/websockify streams it to the browser. The host mapping is strictly 127.0.0.1. Run from the repository root after initializing the submodule, with Docker/Compose installed on an amd64 host:

```sh
export FREESHAPE_VNC_PASSWORD="<choose 8 alphanumeric characters>"
docker compose -f runtime/freeshape/compose.yml up --build -d --wait --wait-timeout 240
```

For Windows PowerShell set `$env:FREESHAPE_VNC_PASSWORD` instead. Open http://127.0.0.1:6080/vnc.html and enter the password. With ORIENTAI running locally over HTTP, /cad/freeshape also offers an embedded desktop; the deployed website only offers a local-session link. The runtime health check requires a visible application window, and upstream --self-test must succeed before launch. The qualification workflow starts the bundled bracket document, validates the window and RFB-over-WebSocket handshake. It does not yet exercise every CAD tool in a browser.

Save models and exported files in /workspace inside the desktop. The named Docker volume retains files when the container stops. Copy an exported STL to your machine using `docker compose -f runtime/freeshape/compose.yml cp freeshape:/workspace/part.stl ./part.stl`, then select it in ORIENTAI. Do not use `down -v` on a workspace containing files you need.

Do not publish port 6080 or 5900 to the internet. VNC's eight-character password is only a local development safeguard. A hosted version needs an approved persistent compute host, HTTPS/WSS, strong per-user authentication and authorization, session isolation, resource quotas, lifecycle cleanup, storage/transfer controls, licensing approval and interactive performance qualification. The prototype does not provision any infrastructure or transfer Boeing data to a server. Docker is not available in the current editing environment; qualification is delegated to the explicit CI workflow and results must be inspected before claiming a working runtime.
