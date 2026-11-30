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
