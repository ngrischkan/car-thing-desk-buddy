#!/bin/bash
# Copies the Desk Buddy screen onto a Car Thing running Nocturne (plugged into this Mac by USB),
# replacing Nocturne's built-in screen, then restarts the Car Thing's browser.
# Run from this folder:  bash push-screen.sh
set -uo pipefail
cd "$(dirname "$0")"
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
