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

## Use com seu próprio Muse + Claude Code

Cada pessoa baixa este repositório, roda a **própria cópia** do hub e conecta o
**próprio** assistente (Muse) e o **próprio** ambiente de código (Claude Code).
Ninguém se conecta ao hub de outra pessoa: o seu `GATEWAY_TOKEN` fica só no seu
`.env`, e o seu túnel aponta só para o seu Mac.

### Pré-requisitos

- Node.js 20 ou maior (`node --version`)
- `cloudflared` para a URL pública:
  - macOS: `brew install cloudflared`
  - Linux: https://developers.cloudflare.com/cloudflare-one/connections/connect/downloads/
- Conta gratuita na Cloudflare (só se quiser endereço fixo — veja abaixo)

### Setup em um comando

```bash
git clone https://github.com/jacquesbelmont/mcp-server-nodejs.git
cd mcp-server-nodejs
npm run setup
```

O setup faz tudo sozinho:

1. Confere Node, npm, curl e `cloudflared`.
2. Instala as dependências (`npm ci`).
3. Cria o `.env` a partir do `.env.example` e gera o `GATEWAY_TOKEN` se faltar.
4. Sobe o hub na porta 3001 (log em `logs/hub.log`).
5. Sobe o túnel e imprime a URL pública + os comandos de conexão.
6. **Monitora e reinicia automaticamente** se hub ou túnel caírem.

Para parar tudo: `Ctrl+C` no terminal do setup. Para subir de novo depois de
reiniciar: `npm run setup` (ele reaproveita token, hub e túnel).

### Conectar o Claude Code

Na mesma máquina, sem token (via stdio):

```bash
claude mcp add mcp-hub -- node /caminho/para/mcp-server-nodejs/src/hub.js
```

Ou via HTTP, com o seu token (o comando completo aparece no fim do setup):

```bash
claude mcp add --transport http mcp-hub https://<sua-url>/mcp --header "Authorization: Bearer <seu-GATEWAY_TOKEN>"
```

### Conectar o Muse

No Muse, conecte o gateway com a URL pública que o setup imprimiu + o mesmo
`GATEWAY_TOKEN` do seu `.env`. O token nunca vai para o repositório: ele fica
só no seu `.env` (que está no `.gitignore`).

### Endereço fixo ou temporário

- **Com login na Cloudflare** (`cloudflared tunnel login` uma vez): o setup usa
  o túnel nomeado `muse-gateway` — o endereço é fixo e não muda a cada restart.
  Se a URL fixa não responder de fora, associe um domínio seu na Cloudflare:
  ```bash
  cloudflared tunnel route dns muse-gateway <seu-dominio>
  # Ex.: cloudflared tunnel route dns muse-gateway mcp.seudominio.com
  ```
  Depois rode: `npm run setup` (ou `PUBLIC_HOSTNAME=mcp.seudominio.com npm run setup`).

- **Sem login**: o setup usa o túnel temporário e **avisa** que a URL muda a
  cada reinício. Para endereço fixo depois, faça o login e rode `npm run setup`
  de novo.

- Para forçar o temporário: `npm run setup -- --quick`.
- Para só o hub local, sem túnel: `npm run setup -- --local`.

### Resiliência (padrão)

- **Monitor automático:** o setup monitora hub e túnel a cada 5 segundos.
  Se um cair, reinicia automaticamente.
- **Health checks:** testa se o hub responde; se não, reinicia.
- **Logs estruturados:** `logs/hub.log` e `logs/tunnel.log` para debug.
- **Reaproveitamento:** rodar `npm run setup` de novo reaproveita processos
  já rodando — não inicia duplicatas.

### Segurança (padrão)

- Mock por padrão em todos os provedores (`SHEETS_MODE=mock`, `TWITTER_MODE=mock`).
- Escrita desligada por padrão (`ALLOW_WRITE=false`). Nada escreve sem flag explícita.
- Nenhum segredo no repositório: `.env` com tokens fica só na sua máquina.

### Problemas comuns

- **Porta 3001 ocupada:** o setup reaproveita o hub que já está rodando. Para
  matar um processo velho: `lsof -ti:3001 | xargs kill` e rode `npm run setup` de novo.
- **Hub ou túnel cai:** o setup reinicia automaticamente (monitor a cada 5s).
  Deixe o terminal do setup aberto e o Mac acordado.
- **401 ao conectar:** confira se o `GATEWAY_TOKEN` do comando é o mesmo do
  `.env` (o setup gera um novo só quando o `.env` não tem nenhum).
- **URL pública não responde:** o agente do túnel pode estar offline (processo parado,
  Mac dormindo, rede caída). Verifique `logs/tunnel.log`.

---

## License

No repository license has been confirmed. Public visibility does not imply permission to redistribute.

[Author: Jacques Belmont](https://github.com/jacquesbelmont)
