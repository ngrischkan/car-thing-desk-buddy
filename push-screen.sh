#!/bin/bash
# Puts the design in screen/ onto the Car Thing.
#   bash push-screen.sh          over Bluetooth, no cable (the Desk Buddy helper sends it)
#   bash push-screen.sh --usb    over a USB cable, the old way; use it if Bluetooth is not an option
set -uo pipefail
cd "$(dirname "$0")"

if [ "${1:-}" != "--usb" ]; then
  OUT="$HOME/DeskBuddy/outbox"; mkdir -p "$OUT"
  ID="push-$(date +%s)-$$"
  [ -f screen/index.html ] || { echo "!! screen/index.html is missing"; exit 1; }
  rm -f "$OUT/push"
  rm -rf "$OUT/screen" && cp -R screen "$OUT/screen" || { echo "!! couldn't copy the screen"; exit 1; }
  echo "$ID" > "$OUT/push"   # last, so the helper never sees half a copy
  echo "== handed to the Desk Buddy helper"
  LAST=""; WAITED=0
  while :; do
    sleep 1; WAITED=$((WAITED + 1))
    if [ -f "$OUT/push" ] && [ "$WAITED" -ge 15 ]; then
      rm -f "$OUT/push"
      echo "!! The helper didn't pick it up. Check for the flag in the menu bar, or run: bash install.sh"
      exit 1
    fi
    IFS=$'\t' read -r SID STATE TEXT 2>/dev/null < "$OUT/status.txt" || continue
    [ "$SID" = "$ID" ] || continue
    [ "$STATE $TEXT" = "$LAST" ] || echo "   $TEXT"
    LAST="$STATE $TEXT"
    case "$STATE" in
      done) echo "== done"; exit 0 ;;
      failed) echo "!! The Car Thing still has its old screen."; exit 1 ;;
      waiting) if [ "$WAITED" -ge 120 ]; then echo "== Still waiting. The helper will send it when the Car Thing connects."; exit 0; fi ;;
    esac
  done
fi

LOG="$HOME/DeskBuddy/push.log"; mkdir -p "$HOME/DeskBuddy"
exec > >(tee "$LOG") 2>&1
HOST="${CARTHING_HOST:-nocturne.local}"
SSHOPTS="-o UserKnownHostsFile=/dev/null -o StrictHostKeyChecking=no -o LogLevel=ERROR -o ConnectTimeout=8"
echo "== looking for the Car Thing at $HOST"
if ! ping -c 1 -t 3 "$HOST" >/dev/null 2>&1; then
  echo "!! Can't reach $HOST. Plug the Car Thing into this Mac with USB, wait ~20s, and try again."
  exit 1
fi
echo "== backing up Nocturne's screen (once) and copying Desk Buddy"
ssh $SSHOPTS root@"$HOST" 'set -e; W=/opt/nocturne/webapps; ls -la $W; [ -d $W/ui.nocturne-original ] || cp -a $W/ui $W/ui.nocturne-original; rm -rf $W/ui.new; mkdir -p $W/ui.new' || { echo "!! ssh failed"; exit 1; }
scp $SSHOPTS -r screen/* root@"$HOST":/opt/nocturne/webapps/ui.new/ || { echo "!! copy failed"; exit 1; }
ssh $SSHOPTS root@"$HOST" 'set -e; W=/opt/nocturne/webapps; rm -rf $W/ui.old; mv $W/ui $W/ui.old; mv $W/ui.new $W/ui; ls $W/ui; systemctl restart chromium-kiosk || systemctl restart cast-shell || reboot'
echo "== done. The Car Thing should now show Desk Buddy."
echo "   To go back to Nocturne's own screen: bash restore-nocturne-screen.sh"
