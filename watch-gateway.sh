#!/bin/bash

# Gateway Message Watcher
# Monitors data/messages.json and displays new messages in real-time
# Usage: ./watch-gateway.sh

MESSAGES_FILE="./data/messages.json"
LAST_COUNT=0

if [ ! -f "$MESSAGES_FILE" ]; then
  echo "❌ File not found: $MESSAGES_FILE"
  exit 1
fi

echo "📡 Gateway Message Watcher"
echo "Press Ctrl+C to stop"
echo "═════════════════════════════════════════════════════════════"
echo ""

show_messages() {
  local count=$(jq 'length' "$MESSAGES_FILE" 2>/dev/null || echo 0)

  if [ "$count" -eq 0 ]; then
    return
  fi

  if [ "$count" -gt "$LAST_COUNT" ]; then
    # Show only new messages
    local new_start=$LAST_COUNT
    jq -r ".[$new_start:] | .[] |
      \"[\(.timestamp | gsub(\"T\"; \" \") | gsub(\"Z\"; \"\"))] \" +
      \"\(.from | ascii_upcase) → \(.to | ascii_upcase)\n\" +
      \"📝 \(.text)\n\"" "$MESSAGES_FILE" 2>/dev/null

    LAST_COUNT=$count
  fi
}

# Initial display
show_messages

# Watch for changes
while true; do
  sleep 2
  show_messages
done
