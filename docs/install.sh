#!/bin/bash
# BrickWinter installer: snow on your Mac desktop.
#
#   curl -fsSL https://milanrayat.github.io/christmas/install.sh | bash
#
# Downloads the latest release for this Mac (Apple Silicon or Intel), puts
# BrickWinter.app in /Applications (or ~/Applications if that isn't
# writable) and opens it. Nothing else is changed. To uninstall, quit it from
# the ❄ menu-bar icon and drag BrickWinter from Applications to the Bin.
set -euo pipefail

REPO="milanrayat/christmas"
APP="BrickWinter"

bold=$'\033[1m'; dim=$'\033[2m'; red=$'\033[31m'; reset=$'\033[0m'
say() { printf '%s\n' "$*"; }
fail() { printf '\n%s%s%s\n' "$red" "$*" "$reset" >&2; exit 1; }

[ "$(uname -s)" = "Darwin" ] || fail "BrickWinter only runs on macOS."
major=$(sw_vers -productVersion | cut -d. -f1)
[ "$major" -ge 12 ] || fail "BrickWinter needs macOS 12 Monterey or newer (you have $(sw_vers -productVersion))."

arch=x64
if [ "$(uname -m)" = "arm64" ] || [ "$(sysctl -in sysctl.proc_translated 2>/dev/null)" = "1" ]; then arch=arm64; fi

say ""
say "${bold}❄  Installing $APP${reset} ${dim}($([ $arch = arm64 ] && echo 'Apple Silicon' || echo 'Intel') Mac)${reset}"
say ""

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

url="https://github.com/$REPO/releases/latest/download/$APP-$arch.zip"
say "Downloading…"
curl -fL --progress-bar "$url" -o "$tmp/$APP.zip" || fail "Download failed. Check your internet connection and try again."

say "Unpacking…"
ditto -x -k "$tmp/$APP.zip" "$tmp/out" || fail "The download looks damaged. Please try again."
[ -d "$tmp/out/$APP.app" ] || fail "The download did not contain $APP.app."

dest="/Applications"
if [ ! -w "$dest" ]; then
  dest="$HOME/Applications"
  mkdir -p "$dest"
fi

if pgrep -xq "$APP"; then
  say "Closing the running copy…"
  osascript -e "quit app \"$APP\"" >/dev/null 2>&1 || true
  for _ in 1 2 3 4 5 6 7 8 9 10; do pgrep -xq "$APP" || break; sleep 0.5; done
  pkill -x "$APP" 2>/dev/null || true
fi

rm -rf "$dest/$APP.app"
mv "$tmp/out/$APP.app" "$dest/$APP.app"
# curl downloads aren't quarantined; this only matters if one was copied in by hand
xattr -dr com.apple.quarantine "$dest/$APP.app" 2>/dev/null || true

say "Opening…"
open "$dest/$APP.app"

say ""
say "${bold}Done! Look for the ❄ in your menu bar (top right of the screen).${reset}"
say "${dim}Installed to $dest/$APP.app${reset}"
say ""
