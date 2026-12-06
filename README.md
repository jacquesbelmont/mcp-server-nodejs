# MCP Sheets Agent | Google Sheets Integration

**Model Context Protocol (MCP) server for structured spreadsheet operations and AI agent workflows.**

![Node.js](https://img.shields.io/badge/Node.js-runtime-339933?logo=nodedotjs&logoColor=white)
![MCP](https://img.shields.io/badge/MCP-stdio-555555)
![Google Sheets](https://img.shields.io/badge/Google%20Sheets-API%20v4-34A853)

## Overview

A custom Node.js MCP server demonstrating external API integration, schema-validated tool calls, read-only defaults, and keyless Google Cloud authentication through Application Default Credentials (ADC) and service account impersonation.

## Architecture

```mermaid
flowchart TD
 A[MCP client] --> B[Official MCP SDK / stdio]
 B --> C[Zod validation]
 C --> D[Access controls]
 D --> E[Local mock data]
 D --> F[Google Cloud ADC]
 F --> G[Service account impersonation]
 G --> H[Google Sheets API v4]
```

## Tools

| Tool | Purpose |
|---|---|
| sheets_read | Retrieve spreadsheet records |
| sheets_preview | Validate and preview a new record |
| sheets_append | Append records when writing is enabled |

## Quick start

```bash
npm ci
npm test
npm run test:mcp
npm run demo
npm run demo -- --approve
```

The last command demonstrates simulated approved writes. Configure your own authorized demonstration spreadsheet and ADC before using live mode:

```bash
export SPREADSHEET_ID="YOUR_SPREADSHEET_ID"
export SHEETS_MODE=google
export ALLOW_WRITE=false
node src/server.js
```

Use a service account with Viewer permission for read-only testing. Do not commit credentials or tokens.

## Recorded validation

The previous documented checkpoint reports eight automated tests, official MCP client/server communication, live read-only Google Sheets retrieval, and keyless impersonation. Write tests used mock data. The historical npm audit reported zero vulnerabilities; rerun it to assess the current dependency state.

## Scope and roadmap

The current demonstration uses deterministic agent logic. LLM integration, Docker execution and actual spreadsheet writes are not validated. Per-operation approval, idempotency, audit logs and secure remote deployment are planned improvements.

**Stack:** JavaScript, Node.js, official MCP SDK, Zod, Google Sheets API, Google Cloud IAM, JSON-RPC/stdio, Node test runner.

## Gateway Muse ↔ Claude Code

A gateway MCP enables message exchange between two AI agents:
- **Claude Code** (local, stdio)
- **Muse** (remote, HTTP)

### Generate and configure the token

```bash
# Generate a secure Bearer token (must be 64 hex characters)
openssl rand -hex 32

# Set the token in your shell session (do not commit)
export GATEWAY_TOKEN="<paste-the-generated-token-here>"
```

### Start the gateway

```bash
# With token set, both stdio (local) and HTTP (port 3001) transports start
npm run gateway

# Or directly:
GATEWAY_TOKEN="..." node src/gateway.js

# If GATEWAY_TOKEN is not set, only stdio starts and HTTP is disabled
```

### Connect Claude Code (local)

```bash
claude mcp add muse-claude-gateway -- node src/gateway.js
```

### Connect Muse (remote HTTP)

**Endpoint:** `http://localhost:3001/mcp` (or public IP/domain via tunnel)

**Headers:**
```
Authorization: Bearer <GATEWAY_TOKEN>
Content-Type: application/json
```

**Example with curl:**
```bash
# Send a message
curl -X POST http://localhost:3001/mcp \
  -H "Authorization: Bearer <GATEWAY_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"send_message","arguments":{"from":"muse","to":"claude","text":"Hello Claude"}}}'

# Read messages for muse
curl -X POST http://localhost:3001/mcp \
  -H "Authorization: Bearer <GATEWAY_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"read_messages","arguments":{"for":"muse"}}}'
```

### Gateway tools

| Tool | Purpose | Requires auth |
|---|---|---|
| **send_message** | Send message from one agent to another. Args: `from` (muse\|claude), `to` (muse\|claude), `text` (1-4000 chars). | Bearer token for HTTP |
| **read_messages** | Read unread messages for agent and mark as read. Args: `for` (muse\|claude), `since_id` (optional). | Bearer token for HTTP |
| **list_messages** | List recent messages without marking read. Args: `limit` (1-100, default 20). | Bearer token for HTTP |

### Message store

Messages are stored in `data/messages.json` (created automatically, not committed):

```json
[
  {
    "id": "uuid",
    "timestamp": "ISO-8601",
    "from": "claude",
    "to": "muse",
    "text": "Hello",
    "read": false
  }
]
```

### Túnel Nomeado (URL Fixa) — Recomendado para Produção

Por padrão, o quick tunnel (`cloudflared tunnel --url`) gera uma URL **descartável** que muda a cada restart. Para ter uma **URL permanente**, crie um túnel nomeado:

#### Passo 1: Fazer login no Cloudflare (uma única vez)

```bash
cloudflared tunnel login
```

Isso abre o navegador. Faça login com sua conta Cloudflare (criar uma é gratuita). Uma vez autenticado, o certificado é salvo em `~/.cloudflared/cert.pem`.

#### Passo 2: Criar o túnel (uma única vez)

```bash
cloudflared tunnel create muse-gateway
```

Isso cria um túnel com um **subdomínio fixo** (ex: `muse-gateway.xxxxx.trycloudflare.com`). Anote o UUID do túnel (mostrado na saída).

#### Passo 3: Configurar o arquivo `~/.cloudflared/config.yml`

```yaml
tunnel: <UUID-do-tunnel>
credentials-file: /Users/jacques/.cloudflared/<UUID>.json

ingress:
  - hostname: muse-gateway.xxxxx.trycloudflare.com
    service: http://localhost:3001
  - service: http_status:404
```

(Substitua `xxxxx` pelo seu ID do Cloudflare e `<UUID>` pelo do túnel.)

#### Passo 4: Subir o túnel (sempre que quiser)

```bash
cloudflared tunnel run muse-gateway
```

A URL **nunca muda**, mesmo com reboots do Mac ou reinicializações do gateway.

#### Passo 5: Passar ao Muse

A URL permanente e o token `GATEWAY_TOKEN` são tudo que o Muse precisa para conectar.

**Por enquanto:** se preferir usar o quick tunnel rápido, rode:
```bash
cloudflared tunnel --url http://localhost:3001
```

Mas saiba que a URL muda a cada restart.

### Exposing to the internet (optional)

**Warning:** Only expose with GATEWAY_TOKEN configured. Use a secure tunnel:

```bash
# Example with ngrok
ngrok http 3001

# Or cloudflare tunnel
cloudflared tunnel run <tunnel-name>
```

Pass the public URL and token to Muse.

---

## Gateway vs Hub: When to Use What

| Feature | Gateway | Hub |
|---------|---------|-----|
| **Purpose** | Agent-to-agent messaging | Multi-provider tools + messaging |
| **Main tools** | send_message, read_messages, list_messages | Provider tools (sheets_*, twitter_*) + messaging |
| **npm script** | `npm run gateway` | `npm run hub` |
| **Port** | 3001 | 3001 (not simultaneous) |
| **Use case** | Claude ↔ Muse communication | Access tools from multiple providers |
| **Extensibility** | None (messaging only) | Pluggable providers (sheets, twitter, etc.) |

**Key Point:** Gateway and Hub are separate processes. Run one at a time. Both use the same port (3001) and Bearer token auth. Choose based on what you need:
- **Need agent messaging only?** → Use **Gateway**
- **Need tool ecosystem?** → Use **Hub**

---

## MCP Hub (Multi-Provider Architecture)

The Hub (`src/hub.js`) extends the gateway with a **pluggable provider architecture**, enabling multiple data sources and tools through a single MCP interface.

### Provider Architecture

Each provider is a self-contained module that:
- Defines a set of tools with schemas
- Handles tool execution and validation
- Supports both mock (development) and live (production) modes
- Is automatically registered with the central registry

```
Hub (stdio + HTTP)
├── ProviderRegistry
│   ├── SheetsProvider (read, preview, append)
│   ├── TwitterProvider (post, search, profile)
│   └── [Future providers...]
└── MessageStore (agent communication)
```

### Included Providers

#### Sheets Provider

Built on the existing Google Sheets integration. Supports:
- `sheets_read` — Retrieve spreadsheet records
- `sheets_preview` — Validate a record without writing
- `sheets_append` — Append records (write-enabled only)

#### Twitter Provider (Scaffold)

Demonstrates extensibility with mock-by-default pattern:
- `twitter_post` — Post to Twitter (mock mode)
- `twitter_search_recent` — Search tweets (mock mode)
- `twitter_profile` — Get profile info (mock mode)

Live mode requires `TWITTER_BEARER_TOKEN` and `TWITTER_MODE=live`.

### Starting the Hub

```bash
# Generate token (same as gateway)
export GATEWAY_TOKEN="$(openssl rand -hex 32)"

# Start hub with sheets provider (default)
npm run hub

# Start hub with sheets + twitter providers
export HUB_PROVIDERS="sheets,twitter"
npm run hub
```

### Hub Tools

All hub tools follow MCP naming standards (underscores only):

| Tool | Purpose |
|---|---|
| **send_message** | Send message between agents |
| **read_messages** | Read unread messages for agent |
| **list_messages** | List recent messages |
| **tools_list_all** | List all available tools from all providers |
| **sheets_read**, **sheets_preview**, **sheets_append** | Sheets operations |
| **twitter_post**, **twitter_search_recent**, **twitter_profile** | Twitter operations (mock) |

### Adding a New Provider

1. Create `src/providers/mynew.js`:
```javascript
export const mynewProvider = {
  name: 'mynew',
  disabled: false,
  
  tools() {
    return [
      {
        name: 'mynew_action',
        description: 'Do something',
        inputSchema: { type: 'object', properties: {} }
      }
    ]
  },
  
  async call(name, args, context) {
    if (name === 'mynew_action') {
      return { result: 'done' }
    }
    throw new Error(`Unknown tool: ${name}`)
  }
}
```

2. Register in `src/hub.js`:
```javascript
if (ENABLED_PROVIDERS.includes('mynew')) {
  registry.register('mynew', mynewProvider)
}
```

3. Enable via environment:
```bash
export HUB_PROVIDERS="sheets,mynew"
npm run hub
```

### Environment Variables

| Variable | Default | Purpose |
|---|---|---|
| `HUB_PORT` | 3001 | HTTP server port |
| `GATEWAY_TOKEN` | (required) | Bearer token for HTTP requests |
| `HUB_PROVIDERS` | sheets | Comma-separated enabled providers |
| `ALLOW_WRITE` | false | Enable write operations |
| `TWITTER_MODE` | mock | twitter: mock or live |
| `TWITTER_BEARER_TOKEN` | (optional) | Twitter API token (live mode) |

---

## License

No repository license has been confirmed. Public visibility does not imply permission to redistribute.

[Author: Jacques Belmont](https://github.com/jacquesbelmont)
