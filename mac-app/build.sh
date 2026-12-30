#!/bin/bash
# Builds Desk Buddy.app (dashboard window + desktop widget) from docs/ and puts it in ~/Applications.
# Needs Apple's command line tools: xcode-select --install
#   bash mac-app/build.sh            build, install and open
#   bash mac-app/build.sh --no-open  build and install only
set -euo pipefail
cd "$(dirname "$0")/.."
[ "$(uname)" = Darwin ] || { echo "This only builds on a Mac."; exit 1; }
WORK=$(mktemp -d); trap 'rm -rf "$WORK"' EXIT
APP="$WORK/Desk Buddy.app"; DEST="$HOME/Applications/Desk Buddy.app"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources/web" "$WORK/icon.iconset" "$HOME/Applications"

swiftc -O -target "$(uname -m)-apple-macos12.0" -o "$APP/Contents/MacOS/DeskBuddyDesktop" mac-app/main.swift
cp -R docs/*.html docs/*.js docs/*.css docs/*.webmanifest docs/fonts docs/icons "$APP/Contents/Resources/web/"
cp mac-app/Info.plist "$APP/Contents/Info.plist"
for s in 16 32 128 256; do
  sips -z $s $s docs/icons/maskable-512.png --out "$WORK/icon.iconset/icon_${s}x${s}.png" >/dev/null
  sips -z $((s*2)) $((s*2)) docs/icons/maskable-512.png --out "$WORK/icon.iconset/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$WORK/icon.iconset" -o "$APP/Contents/Resources/AppIcon.icns"
codesign --force --sign - "$APP"

# replace only an earlier copy of this same app
if [ -e "$DEST" ]; then
  ID=$(/usr/libexec/PlistBuddy -c "Print :CFBundleIdentifier" "$DEST/Contents/Info.plist" 2>/dev/null || true)
  [ "$ID" = com.deskbuddy.desktop ] || { echo "$DEST is a different app. Move it, then run this again."; exit 1; }
  pkill -x DeskBuddyDesktop || true
  rm -rf "$DEST"
fi
ditto "$APP" "$DEST"
echo "Installed $DEST"
[ "${1:-}" = --no-open ] || open "$DEST"
