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

# macOS ties the Bluetooth and Calendar permissions to the app's signature. An ad hoc signature changes with every
# build, so macOS asks again each time. Signing with one certificate, made here once and kept on this Mac, avoids that.
# Deleting this folder means allowing both permissions once more.
SIGNDIR="$LOGDIR/signing"
KEYCHAIN="$SIGNDIR/deskbuddy-signing.keychain-db"
make_identity() {
  echo "== making a signing certificate (first time only)"
  rm -rf "$SIGNDIR"; mkdir -p "$SIGNDIR" && chmod 700 "$SIGNDIR" || return 1
  local t="$BUILD/cert" pw; mkdir -p "$t"
  pw="$(/usr/bin/openssl rand -hex 24)" || return 1
  (umask 077; printf '%s' "$pw" > "$SIGNDIR/password")
  cat > "$t/cert.cnf" <<CNF
[req]
distinguished_name = dn
x509_extensions = ext
prompt = no
[dn]
CN = Desk Buddy Local Signing
[ext]
basicConstraints = critical,CA:false
keyUsage = critical,digitalSignature
extendedKeyUsage = critical,codeSigning
CNF
  /usr/bin/openssl req -x509 -newkey rsa:2048 -nodes -sha256 -days 7300 -config "$t/cert.cnf" \
    -keyout "$t/key.pem" -out "$t/cert.pem" 2>/dev/null || return 1
  /usr/bin/openssl pkcs12 -export -inkey "$t/key.pem" -in "$t/cert.pem" -out "$t/id.p12" -passout "pass:$pw" || return 1
  security create-keychain -p "$pw" "$KEYCHAIN" || return 1
  security unlock-keychain -p "$pw" "$KEYCHAIN" || return 1
  security import "$t/id.p12" -k "$KEYCHAIN" -P "$pw" -T /usr/bin/codesign >/dev/null || return 1
  security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$pw" "$KEYCHAIN" >/dev/null || return 1
  # Written last: its presence means the steps above all worked.
  /usr/bin/openssl x509 -in "$t/cert.pem" -noout -fingerprint -sha1 | sed 's/.*=//; s/://g' > "$SIGNDIR/identity"
}
sign_app() {
  [ -s "$SIGNDIR/identity" ] && [ -f "$KEYCHAIN" ] || make_identity || return 1
  security unlock-keychain -p "$(cat "$SIGNDIR/password")" "$KEYCHAIN" || return 1
  codesign --force --sign "$(cat "$SIGNDIR/identity")" --keychain "$KEYCHAIN" "$1" && codesign --verify --strict "$1"
}

# Build and sign the whole app in a temporary folder: macOS can refuse to re-sign an app already in ~/Applications.
NEWAPP="$BUILD/Desk Buddy Helper.app"
mkdir -p "$NEWAPP/Contents/MacOS"
cp Info.plist "$NEWAPP/Contents/Info.plist"
plutil -replace CFBundleIdentifier -string "$APP_ID" "$NEWAPP/Contents/Info.plist"
cp "$BUILD/DeskBuddyHelper" "$NEWAPP/Contents/MacOS/DeskBuddyHelper"
if sign_app "$NEWAPP"; then
  echo "signed (permissions carry over to the next build)"
else
  echo "!! Could not sign with the local certificate, using an ad hoc signature. macOS will ask for permissions again."
  codesign --force --sign - "$NEWAPP"
fi

echo "== installing app to $APP"
pkill -f "Desk Buddy Helper.app/Contents/MacOS/DeskBuddyHelper" 2>/dev/null || true
rm -rf "$APP"
mkdir -p "$HOME/Applications"
ditto "$NEWAPP" "$APP"
codesign --verify --strict "$APP" && echo "installed signature OK"
rm -rf "$BUILD"   # also removes the temporary copy of the signing key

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
# The old copy can take a moment to shut down, and starting fails until it has.
STARTED=""
for _ in 1 2 3 4 5; do
  if launchctl bootstrap "gui/$(id -u)" "$AGENT"; then STARTED=1; echo "started"; break; fi
  sleep 2
done
[ -n "$STARTED" ] || echo "!! The helper did not start. Run this script again."
echo "== done. Look for the flag in your menu bar. Logs: $LOGDIR/helper.log"
