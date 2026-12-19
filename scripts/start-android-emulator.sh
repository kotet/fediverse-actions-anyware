#!/usr/bin/env bash
# Starts the Android emulator of the dev container and installs Firefox in it.
#
# Usage: scripts/start-android-emulator.sh
#
# Returns once Android has booted and Firefox is installed, and prints the URL of
# a page that shows the screen (see view-android-emulator.mjs). Both keep running
# in the background. Running this again prints the URL of the page already served.
# Stop them with: adb -s emulator-5554 emu kill
set -euo pipefail

avd_name=faa
port=5554
serial="emulator-${port}"
system_image="system-images;android-34;default;x86_64"
apk=/opt/firefox-android.apk
log_file="${TMPDIR:-/tmp}/android-emulator.log"
viewer_script="$(dirname "$0")/view-android-emulator.mjs"
viewer_log_file="${TMPDIR:-/tmp}/android-emulator-viewer.log"
viewer_timeout_seconds=10
boot_timeout_seconds=300

if [ ! -r /dev/kvm ] || [ ! -w /dev/kvm ]; then
  echo "Error: /dev/kvm is missing or not accessible. Rebuild the dev container." >&2
  exit 1
fi

if [ "$(adb -s "$serial" get-state 2>/dev/null || true)" != device ]; then
  # Not grep -q: it may exit early, and pipefail would then report a failure.
  if ! emulator -list-avds | grep -x "$avd_name" > /dev/null; then
    echo no | avdmanager create avd --name "$avd_name" --package "$system_image" --device pixel_6
  fi

  # -gpu swiftshader has hung while Firefox was showing a Mastodon page.
  # The emulator's window would stay gray in the dev container.
  nohup emulator -avd "$avd_name" -port "$port" -no-window \
    -gpu swangle -no-audio -no-boot-anim -no-snapshot \
    > "$log_file" 2>&1 &
  emulator_pid=$!
else
  emulator_pid=
fi

deadline=$((SECONDS + boot_timeout_seconds))
until [ "$(adb -s "$serial" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ]; do
  if [ -n "$emulator_pid" ] && ! kill -0 "$emulator_pid" 2>/dev/null; then
    echo "Error: the emulator exited. See $log_file" >&2
    exit 1
  fi
  if [ "$SECONDS" -ge "$deadline" ]; then
    echo "Error: Android did not boot in ${boot_timeout_seconds}s. See $log_file" >&2
    exit 1
  fi
  sleep 1
done

if ! adb -s "$serial" shell pm path org.mozilla.firefox > /dev/null 2>&1; then
  adb -s "$serial" install "$apk"
fi

# Prints the URL the viewer wrote to its log, or nothing if it does not answer.
viewer_url() {
  local url
  url="$(grep -o 'http://.*' "$viewer_log_file" 2>/dev/null || true)"
  if [ -n "$url" ] && curl -fs --max-time 5 -o /dev/null "$url"; then
    echo "$url"
  fi
}

url="$(viewer_url)"
if [ -z "$url" ]; then
  # The URL gives access to the screen, so only this user may read the log.
  rm -f "$viewer_log_file"
  (umask 077 && exec nohup node "$viewer_script" > "$viewer_log_file" 2>&1) &
  viewer_pid=$!
  deadline=$((SECONDS + viewer_timeout_seconds))
  until url="$(viewer_url)" && [ -n "$url" ]; do
    if ! kill -0 "$viewer_pid" 2>/dev/null || [ "$SECONDS" -ge "$deadline" ]; then
      echo "Error: the screen viewer did not start. See $viewer_log_file" >&2
      exit 1
    fi
    sleep 0.2
  done
fi

echo "Ready: $serial"
echo "Screen: $url"
