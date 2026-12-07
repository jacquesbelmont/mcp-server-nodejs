#!/usr/bin/env node
/**
 * Start-All — Inicializa tudo em 1 comando
 * Hub (3001) + Dashboard (3002) + Muse Agent
 */

import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import crypto from 'node:crypto'

const __dirname = dirname(fileURLToPath(import.meta.url))

const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  blue: '\x1b[34m',
  yellow: '\x1b[33m',
  red: '\x1b[31m'
}

const log = (color, label, msg) => {
  console.log(`${color}[${label}]${colors.reset} ${msg}`)
}

// Setup .env
function setupEnv() {
  const envPath = resolve(__dirname, '.env')

  if (!existsSync(envPath)) {
    log(colors.blue, 'ENV', 'Criando .env...')

    const examplePath = resolve(__dirname, '.env.example')
    let envContent = ''

    if (existsSync(examplePath)) {
      envContent = readFileSync(examplePath, 'utf8')
    } else {
      envContent = `HUB_PORT=3001
HUB_PROVIDERS=sheets,twitter
ALLOW_WRITE=false
SHEETS_MODE=mock
TWITTER_MODE=mock
GATEWAY_TOKEN=
`
    }

    // Gera token
    if (!envContent.match(/GATEWAY_TOKEN=[A-Za-z0-9]+/)) {
      const token = crypto.randomBytes(32).toString('hex')
      envContent = envContent.replace(/GATEWAY_TOKEN=.*/, `GATEWAY_TOKEN=${token}`)
    }

    writeFileSync(envPath, envContent, 'utf8')
    log(colors.green, 'ENV', '.env criado ✓')
  }

  // Lê token
  const envContent = readFileSync(envPath, 'utf8')
  const tokenMatch = envContent.match(/GATEWAY_TOKEN=([A-Za-z0-9]+)/)
  return tokenMatch ? tokenMatch[1] : ''
}

console.clear()
log(colors.green, 'START', '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
log(colors.green, 'START', 'MCP Hub - All Services')
log(colors.green, 'START', '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
console.log('')

const token = setupEnv()
console.log('')

log(colors.blue, 'RUN', 'Iniciando: Hub + Dashboard + Muse')
log(colors.blue, 'RUN', 'Use outro terminal para: npm run setup (para túnel público)')
console.log('')

// Roda tudo em paralelo em subshell
const result = spawnSync('bash', ['-c', `
set -m
npm run hub &
HUB_PID=$!
sleep 2

npm run dashboard &
DASH_PID=$!
sleep 1

npm run muse &
MUSE_PID=$!

echo ""
echo "\\033[32m[READY]\\033[0m ✓ Tudo rodando!"
echo ""
echo "  🌐 Dashboard:   http://localhost:3002"
echo "  🔌 Hub MCP:     http://localhost:3001/mcp"
echo "  🤖 Muse Agent:  Conectado"
echo ""
echo "  📡 Token:"
echo "     ${token}"
echo ""
echo "  🔗 Conectar ao Claude Code:"
echo "     claude mcp add mcp-hub -- node $(pwd)/src/hub.js"
echo ""
echo "  ⏹️  Para parar: Ctrl+C"
echo ""

wait
`], {
  cwd: __dirname,
  stdio: 'inherit',
  shell: true
})
