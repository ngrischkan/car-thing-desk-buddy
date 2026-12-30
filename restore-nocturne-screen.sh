#!/bin/bash
# Puts Nocturne's original screen back.
HOST="${CARTHING_HOST:-nocturne.local}"
SSHOPTS="-o UserKnownHostsFile=/dev/null -o StrictHostKeyChecking=no -o LogLevel=ERROR"
ssh $SSHOPTS root@"$HOST" 'W=/opt/nocturne/webapps; [ -d $W/ui.nocturne-original ] && rm -rf $W/ui && cp -a $W/ui.nocturne-original $W/ui && systemctl restart chromium-kiosk && echo restored'
