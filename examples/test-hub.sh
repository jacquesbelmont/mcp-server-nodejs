#!/bin/bash

# Test Hub MCP Server
# This script verifies that the Hub server correctly lists all provider tools

set -e

# Generate token if not set
if [ -z "$GATEWAY_TOKEN" ]; then
  GATEWAY_TOKEN=$(openssl rand -hex 32)
  echo "🔑 Generated token: $GATEWAY_TOKEN"
fi

export GATEWAY_TOKEN

# Start hub in background
echo "📡 Starting Hub MCP server..."
npm run hub &
HUB_PID=$!

# Give it time to start
sleep 2

# Function to cleanup
cleanup() {
  echo "🛑 Stopping Hub..."
  kill $HUB_PID 2>/dev/null || true
  wait $HUB_PID 2>/dev/null || true
}

trap cleanup EXIT

# Test: List all tools
echo ""
echo "🔍 Testing tools/list endpoint..."
RESPONSE=$(curl -s -X POST http://localhost:3001/mcp \
  -H "Authorization: Bearer $GATEWAY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}')

echo "Response:"
echo "$RESPONSE" | jq '.result.tools[] | {name, description}' 2>/dev/null || echo "$RESPONSE" | jq .

# Check for expected tools
echo ""
echo "✓ Checking for expected tools..."

TOOLS=$(echo "$RESPONSE" | jq -r '.result.tools[].name' 2>/dev/null || echo "")

EXPECTED_TOOLS=(
  "sheets_read"
  "sheets_preview"
  "sheets_append"
  "twitter_post"
  "twitter_search_recent"
  "twitter_profile"
  "send_message"
  "read_messages"
  "list_messages"
)

FOUND_COUNT=0
TOTAL_COUNT=${#EXPECTED_TOOLS[@]}

for tool in "${EXPECTED_TOOLS[@]}"; do
  if echo "$TOOLS" | grep -q "^$tool$"; then
    echo "  ✅ $tool"
    ((FOUND_COUNT++))
  else
    echo "  ❌ $tool (NOT FOUND)"
  fi
done

echo ""
echo "📊 Summary: $FOUND_COUNT/$TOTAL_COUNT tools found"

if [ $FOUND_COUNT -eq $TOTAL_COUNT ]; then
  echo "✅ ALL TOOLS PRESENT - Hub is ready!"
  exit 0
else
  echo "❌ Some tools missing"
  exit 1
fi
