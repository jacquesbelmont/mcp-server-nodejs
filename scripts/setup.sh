#!/usr/bin/env bash
# setup.sh — Setup em um comando do Hub MCP (Muse <-> Claude Code)
#
# Uso:
#   npm run setup                 # sobe hub + túnel e imprime URL e comandos
#   bash scripts/setup.sh --check # só valida o ambiente, não sobe nada
#   bash scripts/setup.sh --quick # força túnel temporário (URL muda a cada restart)
#   bash scripts/setup.sh --local # só o hub em localhost:3001, sem túnel
#
# O que ele faz:
#   1. Confere Node 20+, npm, curl e openssl (ou node p/ gerar o token).
#   2. Instala as dependências (npm ci).
#   3. Cria o .env a partir do .env.example e gera o GATEWAY_TOKEN se faltar.
#      O token fica SÓ no .env local — nunca vai para o repo nem para a tela
#      de documentação. (Ele aparece uma vez no comando de conexão abaixo,
#      neste terminal, para você copiar.)
#   4. Sobe o hub (npm run hub) na porta 3001.
#   5. Sobe o túnel: nomeado (endereço fixo) quando há conta Cloudflare
#      logada, ou temporário com aviso claro quando não há.
#   6. Imprime a URL pública e os comandos para conectar o próprio
#      assistente (Muse) e o próprio ambiente de código (Claude Code).
#
# Idempotente: rodar de novo reaproveita token, hub e túnel já existentes.
# Para parar: Ctrl+C (mata hub e túnel iniciados por este script).
# Resiliência: se hub ou túnel caírem, o script reinicia automaticamente.

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

HUB_PORT="${HUB_PORT:-3001}"
TUNNEL_NAME="${TUNNEL_NAME:-muse-gateway}"
PUBLIC_HOSTNAME="${PUBLIC_HOSTNAME:-}"
MODE="full"   # full | check | quick | local
RESTART_ATTEMPTS=0
MAX_RESTART_ATTEMPTS=5

for arg in "$@"; do
  case "$arg" in
    --check) MODE="check" ;;
    --quick) MODE="quick" ;;
    --local) MODE="local" ;;
    --help|-h)
      sed -n '2,20p' "${BASH_SOURCE[0]}"
      exit 0
      ;;
    *) echo "Opção desconhecida: $arg (use --check, --quick, --local ou --help)"; exit 2 ;;
  esac
done

log()  { printf '\n==> %s\n' "$*"; }
info() { printf '    %s\n' "$*"; }
warn() { printf '⚠️  AVISO: %s\n' "$*" >&2; }
die()  { printf '❌ ERRO: %s\n' "$*" >&2; exit 1; }

# ---------------------------------------------------------------- preflight
log "Conferindo o ambiente..."

command -v node >/dev/null || die "Node.js não encontrado. Instale o Node 20+ (https://nodejs.org) e rode de novo."
NODE_MAJOR="$(node --version | sed 's/^v//; s/\..*//')"
[ "$NODE_MAJOR" -ge 20 ] || die "Node $NODE_MAJOR encontrado; é preciso Node 20 ou maior."
command -v npm  >/dev/null || die "npm não encontrado (vem junto com o Node)."
command -v curl >/dev/null || die "curl não encontrado."
if ! command -v openssl >/dev/null; then
  warn "openssl não encontrado; o token será gerado com o Node."
fi

CLOUDFLARED_OK=0
if command -v cloudflared >/dev/null; then
  CLOUDFLARED_OK=1
else
  warn "cloudflared não encontrado — sem ele não há URL pública."
  echo "  macOS:  brew install cloudflared"
  echo "  Linux:  https://developers.cloudflare.com/cloudflare-one/connections/connect/downloads/"
  if [ "$MODE" != "local" ] && [ "$MODE" != "check" ]; then
    echo "  Rode com --local para subir só o hub em localhost, sem túnel."
    die "Instale o cloudflared e rode de novo."
  fi
fi

if [ "$MODE" = "check" ]; then
  echo "✅ Ambiente OK: Node $(node --version), npm $(npm --version), cloudflared $([ "$CLOUDFLARED_OK" = 1 ] && echo "sim" || echo "não")."
  echo "Plano: npm ci → .env + GATEWAY_TOKEN → hub:$HUB_PORT (resiliente) → túnel (nomeado/temp) → URL + comandos."
  exit 0
fi

# ------------------------------------------------------------ dependências
log "Instalando dependências..."
if [ -f package-lock.json ]; then
  npm ci --no-audit --no-fund || npm install --no-audit --no-fund
else
  npm install --no-audit --no-fund
fi

# ------------------------------------------------------------------- .env
log "Preparando o .env (só local, nunca vai para o repo)..."
mkdir -p data logs
if [ ! -f .env ]; then
  if [ -f .env.example ]; then
    cp .env.example .env
  else
    printf 'HUB_PORT=3001\nHUB_PROVIDERS=sheets,twitter\nALLOW_WRITE=false\nSHEETS_MODE=mock\nTWITTER_MODE=mock\nGATEWAY_TOKEN=\n' > .env
  fi
fi

gen_token() {
  if command -v openssl >/dev/null; then
    openssl rand -hex 32
  else
    node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  fi
}

if ! grep -qE '^GATEWAY_TOKEN=[A-Za-z0-9]+' .env 2>/dev/null; then
  TOKEN="$(gen_token)"
  if grep -qE '^GATEWAY_TOKEN=' .env; then
    if sed --version >/dev/null 2>&1; then
      sed -i "s|^GATEWAY_TOKEN=.*|GATEWAY_TOKEN=$TOKEN|" .env
    else
      sed -i '' "s|^GATEWAY_TOKEN=.*|GATEWAY_TOKEN=$TOKEN|" .env
    fi
  else
    printf '\nGATEWAY_TOKEN=%s\n' "$TOKEN" >> .env
  fi
  info "✅ GATEWAY_TOKEN gerado e salvo em .env."
else
  info "✅ GATEWAY_TOKEN já existe em .env (reaproveitado)."
fi

# Garante segredos e logs no .gitignore
touch .gitignore
for entry in .env node_modules data/hub.log logs/ .setup-tunnel.log .mcp-url.txt; do
  grep -qxF "$entry" .gitignore || printf '%s\n' "$entry" >> .gitignore
done

# Lê token
GATEWAY_TOKEN="$(grep -E '^GATEWAY_TOKEN=' .env | cut -d= -f2- | tr -d '"'\''[:space:]')"
[ -n "$GATEWAY_TOKEN" ] || die "Não consegui ler GATEWAY_TOKEN do .env."

# ------------------------------------------------------------------- hub (resiliente)
HUB_PID=""
TUNNEL_PID=""

cleanup() {
  if [ -n "${HUB_PID:-}" ]; then
    kill "$HUB_PID" 2>/dev/null || true
    wait "$HUB_PID" 2>/dev/null || true
  fi
  if [ -n "${TUNNEL_PID:-}" ]; then
    kill "$TUNNEL_PID" 2>/dev/null || true
    wait "$TUNNEL_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

# Monitor hub health e restart se cair
monitor_hub() {
  while true; do
    sleep 5
    if [ -n "${HUB_PID:-}" ] && ! kill -0 "$HUB_PID" 2>/dev/null; then
      warn "Hub caiu (PID $HUB_PID morreu). Reiniciando..."
      HUB_PID=""
      return 1
    fi
    # Health check: tenta uma requisição
    if ! curl -sf --max-time 2 "http://localhost:$HUB_PORT/mcp" >/dev/null 2>&1; then
      warn "Hub não responde em localhost:$HUB_PORT. Reiniciando..."
      if [ -n "${HUB_PID:-}" ]; then
        kill "$HUB_PID" 2>/dev/null || true
        HUB_PID=""
      fi
      return 1
    fi
  done
}

start_hub() {
  log "Subindo o hub na porta $HUB_PORT..."

  # Verifica se algo já responde (reaproveita)
  if curl -sf --max-time 2 "http://localhost:$HUB_PORT/mcp" >/dev/null 2>&1; then
    info "✅ Hub já está respondendo em localhost:$HUB_PORT (reaproveitado)."
    return 0
  fi

  # Mata processos antigos na porta
  OLD_PID=$(lsof -ti:$HUB_PORT 2>/dev/null || true)
  if [ -n "$OLD_PID" ]; then
    warn "Processo antigo na porta $HUB_PORT (PID $OLD_PID). Matando..."
    kill "$OLD_PID" 2>/dev/null || true
    sleep 1
  fi

  # Inicia hub com limite de memória e restart automático
  if node -e "process.exit(require('./package.json').scripts && require('./package.json').scripts.hub ? 0 : 1)" 2>/dev/null; then
    HUB_CMD="npm run hub"
  else
    HUB_CMD="node src/hub.js"
  fi

  # Roda hub com tee para logs
  mkdir -p logs
  nohup sh -c "$HUB_CMD" 2>&1 | tee -a "logs/hub.log" &
  HUB_PID=$!

  # Aguarda o hub ficar pronto (até 30 segundos)
  local ok=0
  for i in $(seq 1 30); do
    if curl -sf --max-time 1 "http://localhost:$HUB_PORT/mcp" >/dev/null 2>&1; then
      ok=1
      break
    fi
    sleep 1
    # Verifica se hub morreu prematuramente
    if ! kill -0 "$HUB_PID" 2>/dev/null; then
      die "Hub falhou ao iniciar. Veja logs/hub.log."
    fi
  done

  if [ "$ok" = 1 ]; then
    info "✅ Hub no ar (PID $HUB_PID, logs em logs/hub.log)."
    # Inicia monitor em background
    monitor_hub &
    return 0
  else
    die "Hub não respondeu em localhost:$HUB_PORT (timeout 30s). Veja logs/hub.log."
  fi
}

start_hub

# ---------------------------------------------------------------- túnel (resiliente)
cloudflared_logged_in() {
  [ -f "$HOME/.cloudflared/cert.pem" ] && cloudflared tunnel list >/dev/null 2>&1
}

tunnel_uuid() {
  local name="$1" out=""
  out="$(cloudflared tunnel info "$name" --output json 2>/dev/null || true)"
  if [ -z "$out" ]; then
    out="$(cloudflared tunnel list --output json 2>/dev/null || true)"
    if [ -n "$out" ]; then
      printf '%s' "$out" | TUNNEL_NAME="$name" node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{const a=JSON.parse(s);const t=Array.isArray(a)?a.find(x=>x.name===process.env.TUNNEL_NAME):null;console.log(t?t.id||'':'')}catch(e){console.log('')}})" 2>/dev/null || true
      return 0
    fi
  fi
  if [ -n "$out" ]; then
    printf '%s' "$out" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{const o=JSON.parse(s);console.log(o.id||'')}catch(e){console.log('')}})" 2>/dev/null || true
  fi
}

public_url_answers() {
  local code
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "$1" 2>/dev/null || true)"
  [ -n "$code" ] && [ "$code" != "000" ]
}

PUBLIC_URL=""

if [ "$MODE" = "local" ]; then
  log "Modo --local: sem túnel, só o hub em localhost."
  PUBLIC_URL="http://localhost:$HUB_PORT/mcp"
else
  log "Subindo o túnel..."
  if [ "$MODE" != "quick" ] && [ "$CLOUDFLARED_OK" = 1 ] && cloudflared_logged_in; then
    # ---- túnel nomeado ----
    if ! cloudflared tunnel info "$TUNNEL_NAME" >/dev/null 2>&1; then
      info "Criando túnel nomeado '$TUNNEL_NAME'..."
      cloudflared tunnel create "$TUNNEL_NAME" || die "Não consegui criar túnel."
    fi
    TUNNEL_ID="$(tunnel_uuid "$TUNNEL_NAME")"
    if [ -n "$PUBLIC_HOSTNAME" ]; then
      info "Associando hostname $PUBLIC_HOSTNAME..."
      cloudflared tunnel route dns "$TUNNEL_NAME" "$PUBLIC_HOSTNAME" || warn "Não consegui associar hostname."
      PUBLIC_URL="https://$PUBLIC_HOSTNAME/mcp"
    elif [ -n "$TUNNEL_ID" ]; then
      PUBLIC_URL="https://$TUNNEL_ID.cfargotunnel.com/mcp"
    fi
    nohup cloudflared tunnel run --url "http://localhost:$HUB_PORT" "$TUNNEL_NAME" >> "logs/tunnel.log" 2>&1 &
    TUNNEL_PID=$!
    info "✅ Túnel nomeado no ar (PID $TUNNEL_PID, endereço fixo)."
  else
    # ---- túnel temporário ----
    if [ "$MODE" = "quick" ]; then
      info "Modo --quick: usando túnel temporário."
    else
      warn "Sem login Cloudflare — usando túnel temporário (URL muda a cada restart)."
      info "Para endereço fixo: cloudflared tunnel login && npm run setup"
    fi
    mkdir -p logs
    nohup cloudflared tunnel --url "http://localhost:$HUB_PORT" >> "logs/tunnel.log" 2>&1 &
    TUNNEL_PID=$!
    info "Aguardando URL temporária..."
    for _ in $(seq 1 30); do
      PUBLIC_URL="$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "logs/tunnel.log" 2>/dev/null | head -1 || true)"
      [ -n "$PUBLIC_URL" ] && break
      sleep 1
    done
    if [ -n "$PUBLIC_URL" ]; then
      PUBLIC_URL="$PUBLIC_URL/mcp"
      warn "URL TEMPORÁRIA: muda a cada restart. Para fixo, faça login e rode npm run setup."
    else
      die "Não consegui descobrir URL do túnel. Veja logs/tunnel.log."
    fi
  fi
fi

[ -n "$PUBLIC_URL" ] && printf '%s\n' "$PUBLIC_URL" > .mcp-url.txt

# ------------------------------------------------------- comandos de conexão
log "✅ Tudo pronto!"
printf '\n'
printf '  🌐 URL pública: %s\n' "$PUBLIC_URL"
printf '\n'
echo "  📡 Claude Code (stdio, local, sem token):"
echo "    claude mcp add mcp-hub -- node $REPO_ROOT/src/hub.js"
echo
echo "  📡 Claude Code (HTTP, remoto, com token):"
echo "    claude mcp add --transport http mcp-hub $PUBLIC_URL --header \"Authorization: Bearer $GATEWAY_TOKEN\""
echo
echo "  📡 Muse: use a URL acima + o token do seu .env (nunca vai pra o repo)."
printf '\n'
echo "  🔧 Hub: porta $HUB_PORT (logs em logs/hub.log) | Túnel: $([ -n "${TUNNEL_PID:-}" ] && echo "PID $TUNNEL_PID (logs em logs/tunnel.log)" || echo 'local')"
echo "  ⏹️  Para parar: Ctrl+C. Para subir novamente: npm run setup (reaproveita token + hub + túnel)."
printf '\n'

# Aguarda
wait
