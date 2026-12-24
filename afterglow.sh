#!/usr/bin/env bash
# Afterglow on macOS and Linux, using a browser you already have.
#   ./afterglow.sh                 play now, full screen (any key or mouse movement ends it)
#   ./afterglow.sh play lava-lamps play one saver
#   ./afterglow.sh settings        browse the gallery and change settings
#   ./afterglow.sh watch 10        stay in the background and start after 10 idle minutes
set -u
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
profile="${AFTERGLOW_PROFILE:-${XDG_CONFIG_HOME:-$HOME/.config}/afterglow-browser}"

find_browser() {
  if [ -n "${AFTERGLOW_BROWSER:-}" ]; then echo "$AFTERGLOW_BROWSER"; return; fi
  local b
  for b in "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser" "/Applications/Chromium.app/Contents/MacOS/Chromium"; do
    [ -x "$b" ] && { echo "$b"; return; }
  done
  for b in google-chrome google-chrome-stable chromium chromium-browser microsoft-edge brave-browser; do
    command -v "$b" >/dev/null 2>&1 && { command -v "$b"; return; }
  done
}

idle_seconds() {
  if [ "$(uname)" = Darwin ]; then ioreg -c IOHIDSystem | awk '/HIDIdleTime/ {print int($NF/1000000000); exit}'
  elif command -v xprintidle >/dev/null 2>&1; then echo $(( $(xprintidle) / 1000 ))
  else echo "watch needs xprintidle on X11. On Wayland, let swayidle or hypridle run: $here/afterglow.sh play" >&2; return 1; fi
}

open_page() { # page, extra browser flags
  local url="file://$here/web/$1"; shift
  "$browser" --user-data-dir="$profile" --no-first-run --no-default-browser-check "$@" "--app=${url// /%20}"
}

browser="$(find_browser)"
[ -n "$browser" ] || { echo "No Chrome, Edge, Brave or Chromium found. You can still open $here/web/index.html in any modern browser, or set AFTERGLOW_BROWSER."; exit 1; }

case "${1:-play}" in
  settings) open_page index.html --window-size=1280,860 ;;
  play) open_page "play.html?close=1${2:+&saver=$2}" --start-fullscreen --kiosk ;;
  watch)
    limit=$(( ${2:-10} * 60 )); idle_seconds >/dev/null || exit 1
    echo "Afterglow starts after ${2:-10} idle minutes. Press Ctrl+C to stop."
    while sleep 5; do [ "$(idle_seconds)" -ge "$limit" ] && open_page "play.html?close=1" --start-fullscreen --kiosk; done ;;
  *) sed -n '2,6p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
