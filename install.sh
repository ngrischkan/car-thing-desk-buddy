#!/bin/bash
# Builds the Desk Buddy helper, installs it to ~/Applications, and starts it at login.
# Run from this folder:  bash install.sh
set -uo pipefail
cd "$(dirname "$0")"
LOGDIR="$HOME/DeskBuddy"; mkdir -p "$LOGDIR"
LOG="$LOGDIR/build.log"
exec > >(tee "$LOG") 2>&1
echo "== Desk Buddy helper install $(date)"
sw_vers; uname -m

if ! xcrun --find swiftc >/dev/null 2>&1; then
  echo "!! Apple's command line tools are missing. Run: xcode-select --install   then run this script again."
  exit 1
fi
xcrun swiftc --version

APP="$HOME/Applications/Desk Buddy Helper.app"
# Keep the ID of an earlier install, so macOS remembers its permissions and only one copy starts at login.
APP_ID="com.deskbuddy.helper"
for f in "$HOME"/Library/LaunchAgents/com.*deskbuddy.helper.plist; do
  if [ -e "$f" ]; then APP_ID="$(basename "$f" .plist)"; break; fi
done
BUILD="$(mktemp -d)"
echo "== compiling"
if ! xcrun swiftc -O -swift-version 5 -o "$BUILD/DeskBuddyHelper" Sources/*.swift \
    -framework AppKit -framework IOBluetooth -framework CoreGraphics -framework Network -framework CryptoKit -framework EventKit; then
  echo "!! COMPILE FAILED (log saved to $LOG)"
  exit 1
fi

echo "== installing app to $APP"
pkill -f "Desk Buddy Helper.app/Contents/MacOS/DeskBuddyHelper" 2>/dev/null || true
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS"
cp Info.plist "$APP/Contents/Info.plist"
plutil -replace CFBundleIdentifier -string "$APP_ID" "$APP/Contents/Info.plist"
cp "$BUILD/DeskBuddyHelper" "$APP/Contents/MacOS/DeskBuddyHelper"
codesign --force --sign - "$APP" && echo "signed (ad hoc)"

echo "== login item"
mkdir -p "$HOME/Library/LaunchAgents"
AGENT="$HOME/Library/LaunchAgents/$APP_ID.plist"
cat > "$AGENT" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$APP_ID</string>
  <key>ProgramArguments</key><array><string>$APP/Contents/MacOS/DeskBuddyHelper</string></array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>
  <key>ProcessType</key><string>Interactive</string>
  <key>StandardErrorPath</key><string>$LOGDIR/helper.stderr.log</string>
</dict></plist>
PLIST
launchctl bootout "gui/$(id -u)/$APP_ID" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$AGENT" && echo "started"
echo "== done. Look for the flag in your menu bar. Logs: $LOGDIR/helper.log"
