# Claude Code Setup

This document describes how to use this MCP server with Claude Code.

## Quick Start

### 1. Prerequisites

- Node.js >= 20
- npm or yarn
- Claude Code CLI

### 2. Install Dependencies

```bash
npm ci
```

### 3. Run Tests

```bash
npm test
```

### 4. Start the Server

Three options available:

#### Option A: Original Sheets Server (Stdio Only)

```bash
npm start
```

Provides only Sheets tools, no HTTP support.

#### Option B: Gateway (Stdio + HTTP)

```bash
export GATEWAY_TOKEN="$(openssl rand -hex 32)"
npm run gateway
```

The gateway will listen on:
- **stdio** for local Claude Code (no token required)
- **HTTP** on port 3001 for remote clients (Bearer token required)

Provides agent communication tools (send_message, read_messages, list_messages).

#### Option C: Hub (Pluggable Providers)

```bash
export GATEWAY_TOKEN="$(openssl rand -hex 32)"
export HUB_PROVIDERS="sheets,twitter"  # optional, defaults to "sheets"
npm run hub
```

The hub will listen on:
- **stdio** for local Claude Code
- **HTTP** on port 3001 for remote clients

Provides multi-provider tools through a registry pattern:
- Sheets: `sheets_read`, `sheets_preview`, `sheets_append`
- Twitter: `twitter_post`, `twitter_search_recent`, `twitter_profile` (mock)
- Message tools: `send_message`, `read_messages`, `list_messages`

### 5. Connect to Claude Code

```bash
claude mcp add muse-claude-gateway -- node src/gateway.js
```

## Development

### Project Structure

```
├── src/
│   ├── gateway.js                 # MCP gateway (stdio + HTTP)
│   ├── hub.js                     # Hub with pluggable providers
│   ├── store.js                   # Message storage (atomic writes)
│   ├── server.js                  # Original sheets MCP server
│   ├── core.js                    # Core utilities
│   ├── google.js                  # Google Sheets integration
│   └── providers/
│       ├── registry.js            # Provider registry
│       ├── sheets.js              # Sheets provider
│       └── twitter.js             # Twitter provider (scaffold)
├── test/
│   ├── gateway.test.js            # Gateway tests (7 tests)
│   ├── core.test.js               # Core utilities tests (8 tests)
│   ├── hub.test.js                # Hub & provider tests (11 tests)
│   └── mcp.test.js                # MCP protocol tests
├── data/
│   ├── messages.json              # (Generated) Message store
│   └── demo.json                  # Demo spreadsheet data
├── watch-gateway.js               # Real-time message monitor
├── package.json
├── README.md
└── CLAUDE.md                      # This file
```

### Running Tests

```bash
# All tests
npm test

# Watch mode
npm test -- --watch
```

### Environment Variables

```bash
# Gateway security token (required for HTTP)
export GATEWAY_TOKEN="$(openssl rand -hex 32)"

# Optional: Google Sheets
export SHEETS_MODE=google
export SPREADSHEET_ID=your-sheet-id

# Optional: Allow writes
export ALLOW_WRITE=false
```

### Message Monitoring

Watch messages in real-time:

```bash
node watch-gateway.js
```

This displays:
- Timestamp
- Sender (CLAUDE or MUSE)
- Recipient
- Message text

## Gateway API

### Tools Available

#### 1. `send_message`

Send a message from one agent to another.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "send_message",
    "arguments": {
      "from": "claude",
      "to": "muse",
      "text": "Hello from Claude!"
    }
  }
}
```

**Validation:**
- `from` and `to` must be different ("claude" or "muse")
- `text`: 1-4000 characters

**Response:**
```json
{
  "result": {
    "content": [{
      "type": "text",
      "text": "{\"id\": \"uuid\", \"timestamp\": \"ISO-8601\"}"
    }]
  }
}
```

#### 2. `read_messages`

Read unread messages and mark them as read.

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "method": "tools/call",
  "params": {
    "name": "read_messages",
    "arguments": {
      "for": "claude",
      "since_id": "optional-uuid"
    }
  }
}
```

**Response:**
```json
{
  "result": {
    "content": [{
      "type": "text",
      "text": "[{\"id\": \"uuid\", \"timestamp\": \"...\", \"from\": \"muse\", \"to\": \"claude\", \"text\": \"...\", \"read\": true}]"
    }]
  }
}
```

#### 3. `list_messages`

List recent messages without marking as read.

```json
{
  "jsonrpc": "2.0",
  "id": 3,
  "method": "tools/call",
  "params": {
    "name": "list_messages",
    "arguments": {
      "limit": 20
    }
  }
}
```

**Validation:**
- `limit`: 1-100 (default 20)

#### 4. `initialize`

MCP protocol handshake (HTTP only).

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "initialize",
  "params": {
    "protocolVersion": "2025-06-18",
    "capabilities": {},
    "clientInfo": {"name": "my-client", "version": "1.0"}
  }
}
```

**Response:**
```json
{
  "result": {
    "protocolVersion": "2025-06-18",
    "capabilities": {"tools": {}},
    "serverInfo": {"name": "muse-claude-gateway", "version": "0.1.0"}
  }
}
```

**Note:** The gateway negotiates the `protocolVersion` — it returns the version the client requests.

#### 5. `tools/list`

List available tools (HTTP only).

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "method": "tools/list"
}
```

## Security

### For Local (stdio)

- No token required
- Only accessible from this machine
- Secure by default

### For Remote (HTTP)

- **Bearer token required:** `Authorization: Bearer <GATEWAY_TOKEN>`
- Token from `GATEWAY_TOKEN` env var
- Never hardcode or commit tokens
- Generate: `openssl rand -hex 32`

### Best Practices

1. **Never commit** `.env` or `GATEWAY_TOKEN`
2. **Always use** `Bearer` authentication for HTTP
3. **Rotate tokens** if exposed
4. **Store securely** (env vars, secret managers, not code)
5. **Data isolation** — each agent only sees their own messages

## Troubleshooting

### Gateway won't start

```bash
# Check if port 3001 is in use
lsof -i :3001

# Kill existing process
killall node

# Start fresh
npm run gateway
```

### No GATEWAY_TOKEN set

```bash
# If HTTP doesn't start, check:
echo $GATEWAY_TOKEN

# Generate if missing
export GATEWAY_TOKEN="$(openssl rand -hex 32)"
```

### Initialize fails with protocol version

The gateway negotiates `protocolVersion`. Ensure you're sending a valid version that the gateway can echo back.

## Next Steps

1. **For Local Development:** Use `npm start` or `npm run gateway`
2. **For Remote (Muse):** Use HTTP tunnel (ngrok/Cloudflare) + Bearer token
3. **For Production:** Configure named Cloudflare Tunnel (fixed URL)

## Support

For issues or questions:
1. Check the README for gateway documentation
2. Review test cases in `test/gateway.test.js`
3. Watch messages with `node watch-gateway.js`
4. Check logs: `npm test` for unit tests
