FROM mcr.microsoft.com/devcontainers/base:bookworm

# firefox dependencies
RUN --mount=type=cache,target=/var/cache/apt \
    apt-get update && export DEBIAN_FRONTEND=noninteractive \
    && apt-get -y install --no-install-recommends \
        libgtk-3-0 \
        libasound2 \
        libx11-xcb1 \
        fonts-noto \
        fonts-noto-cjk \
        fonts-noto-color-emoji

# install firefox dev edition
RUN curl --location "https://download.mozilla.org/?product=firefox-devedition-latest-ssl&os=linux64&lang=en-US" | tar --extract --verbose --preserve-permissions --xz --directory /opt
RUN ln -s /opt/firefox/firefox /usr/local/bin/firefox

# install nodejs (for cspell)
ARG NODE_VERSION=24.18.0
RUN --mount=type=cache,target=/var/lib/apt/lists,sharing=locked \
    --mount=type=cache,target=/var/cache/apt,sharing=locked \
    apt-get update \
    && apt-get install -y --no-install-recommends \
        curl \
    && curl -fsSL --compressed "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-x64.tar.xz" | tar xJ -C /usr/local
ENV PATH=/usr/local/node-v${NODE_VERSION}-linux-x64/bin:${PATH}

RUN npm install --global web-ext

# Android emulator and Firefox for Android, for checking the extension on Android.
# Running the emulator needs /dev/kvm, which devcontainer.json passes to the container.
RUN --mount=type=cache,target=/var/lib/apt/lists,sharing=locked \
    --mount=type=cache,target=/var/cache/apt,sharing=locked \
    apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
        openjdk-17-jre-headless \
        unzip \
        libdrm2 \
        libgbm1 \
        libice6 \
        libpulse0 \
        libsm6 \
        libxkbfile1

ENV ANDROID_HOME=/opt/android-sdk
ENV PATH=${PATH}:${ANDROID_HOME}/cmdline-tools/latest/bin:${ANDROID_HOME}/platform-tools:${ANDROID_HOME}/emulator
ARG ANDROID_CMDLINE_TOOLS_VERSION=17093898
ARG ANDROID_CMDLINE_TOOLS_SHA256=c71a5ad028f8cd0ed744b0876beb0007f93d082a7ba3e215685bb2b6420da9d3
RUN curl -fsSL "https://dl.google.com/android/repository/commandlinetools-linux-${ANDROID_CMDLINE_TOOLS_VERSION}_latest.zip" -o /tmp/tools.zip \
    && echo "${ANDROID_CMDLINE_TOOLS_SHA256}  /tmp/tools.zip" | sha256sum --check \
    && mkdir -p "${ANDROID_HOME}/cmdline-tools" \
    && unzip -q /tmp/tools.zip -d "${ANDROID_HOME}/cmdline-tools" \
    && mv "${ANDROID_HOME}/cmdline-tools/cmdline-tools" "${ANDROID_HOME}/cmdline-tools/latest" \
    && rm /tmp/tools.zip \
    && yes | sdkmanager "platform-tools" "emulator" "system-images;android-34;default;x86_64" > /dev/null \
    # sdkmanager leaves the tools executable by root only.
    && chmod -R a+rX "${ANDROID_HOME}"

ARG FIREFOX_ANDROID_VERSION=162.0.1
ARG FIREFOX_ANDROID_SHA256=2a7e00a2707a011310eb1ceca8b8557b72d423ddeace27fc0f98b3086081d33a
RUN curl -fsSL "https://archive.mozilla.org/pub/fenix/releases/${FIREFOX_ANDROID_VERSION}/android/fenix-${FIREFOX_ANDROID_VERSION}-android-x86_64/fenix-${FIREFOX_ANDROID_VERSION}.multi.android-x86_64.apk" -o /opt/firefox-android.apk \
    && echo "${FIREFOX_ANDROID_SHA256}  /opt/firefox-android.apk" | sha256sum --check
