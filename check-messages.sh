#!/bin/bash

# Monitor new messages from Muse for Claude
# Usage: GATEWAY_TOKEN=... ./check-messages.sh

if [ -z "$GATEWAY_TOKEN" ]; then
  echo "❌ GATEWAY_TOKEN not set"
  exit 1
fi

echo "📡 Checking for messages from Muse to Claude..."
echo "Press Ctrl+C to stop"
echo ""

LAST_ID=""

while true; do
  if [ -z "$LAST_ID" ]; then
    RESPONSE=$(curl -s -X POST http://localhost:3001/mcp \
      -H "Authorization: Bearer $GATEWAY_TOKEN" \
      -H "Content-Type: application/json" \
      -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"read_messages","arguments":{"for":"claude"}}}' 2>/dev/null)
  else
    RESPONSE=$(curl -s -X POST http://localhost:3001/mcp \
      -H "Authorization: Bearer $GATEWAY_TOKEN" \
      -H "Content-Type: application/json" \
      -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"tools/call\",\"params\":{\"name\":\"read_messages\",\"arguments\":{\"for\":\"claude\",\"since_id\":\"$LAST_ID\"}}}" 2>/dev/null)
  fi

  MESSAGES=$(echo "$RESPONSE" | jq -r '.result.content[0].text // empty' 2>/dev/null | jq -r '.[] | select(.from == "muse") | .id as $id | "\n📨 [\($id | .[0:8])] \(.timestamp)\n   FROM: \(.from)\n   TEXT: \(.text)\n"' 2>/dev/null)

  if [ ! -z "$MESSAGES" ]; then
    echo "$MESSAGES"
    LAST_ID=$(echo "$RESPONSE" | jq -r '.result.content[0].text // empty' 2>/dev/null | jq -r '.[-1].id // empty' 2>/dev/null)
  fi

  sleep 2
done
