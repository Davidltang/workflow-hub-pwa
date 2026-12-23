#!/usr/bin/env bash
# Installs (or updates) the background job that pushes this Mac's AI usage every 30 minutes.
# macOS blocks background jobs from reading ~/Documents, so the job runs from a copy in
# ~/Library/Application Support/WorkflowHub. Run this again after every git pull that changes sync/.
# Remove: launchctl bootout gui/$(id -u)/com.david.workflow-hub-sync; rm the plist and that folder.
set -euo pipefail
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEST="$HOME/Library/Application Support/WorkflowHub"
LABEL="com.david.workflow-hub-sync"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
CONF="$SRC/hub.conf"; [[ -f "$CONF" ]] || CONF="$HOME/Documents/Workflow/hub/hub.conf"

mkdir -p "$DEST" "$HOME/Library/LaunchAgents"
install -m 644 "$SRC/sync_to_hub.py" "$SRC/collect_agents.py" "$DEST/"
install -m 600 "$CONF" "$DEST/hub.conf"

cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/bin/python3</string>
    <string>$DEST/sync_to_hub.py</string>
  </array>
  <key>StartInterval</key>
  <integer>1800</integer>
  <key>RunAtLoad</key>
  <true/>
</dict>
</plist>
PL
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
for _ in 1 2 3 4 5; do launchctl bootstrap "gui/$(id -u)" "$PLIST" 2>/dev/null && break; sleep 1; done
launchctl print "gui/$(id -u)/$LABEL" >/dev/null
echo "Installed. Log: $DEST/sync.log"
