FROM python:3.11-slim-bookworm
ENV DEBIAN_FRONTEND=noninteractive PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 DISPLAY=:99 QT_QPA_PLATFORM=xcb PYOPENGL_PLATFORM=glx LIBGL_ALWAYS_SOFTWARE=1 FREESHAPE_NO_SPLASH=1
RUN apt-get update && apt-get install -y --no-install-recommends \
    xvfb xauth x11vnc novnc websockify fluxbox xdotool x11-utils curl nginx apache2-utils \
    libgl1 libgl1-mesa-dri libegl1 libglu1-mesa libglib2.0-0 libdbus-1-3 libxkbcommon-x11-0 \
    libxcb-cursor0 libxcb-icccm4 libxcb-image0 libxcb-keysyms1 libxcb-render-util0 libxcb-xinerama0 libxcb-xkb1 libxcb-shape0 libxcb-randr0 libxcb-xfixes0 libxcb-sync1 \
    fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
RUN useradd --create-home --uid 10001 --shell /bin/bash cad && mkdir -p /workspace /opt/freeshape && chown cad:cad /workspace
WORKDIR /opt/freeshape
COPY external/FreeShape/ ./
RUN test -f LICENSE && test -f freeshape/__main__.py && python -m pip install --no-cache-dir .
COPY runtime/freeshape/start.sh /usr/local/bin/start-freeshape
COPY runtime/freeshape/health.sh /usr/local/bin/health-freeshape
COPY runtime/freeshape/gateway.py /usr/local/bin/freeshape-gateway.py
RUN chmod 0755 /usr/local/bin/start-freeshape /usr/local/bin/health-freeshape
USER cad
WORKDIR /workspace
EXPOSE 6080
HEALTHCHECK --interval=15s --timeout=5s --start-period=90s --retries=4 CMD ["/usr/local/bin/health-freeshape"]
ENTRYPOINT ["/usr/local/bin/start-freeshape"]
