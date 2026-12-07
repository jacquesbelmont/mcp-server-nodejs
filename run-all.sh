#!/bin/bash

# Script para religar Hub + Túnel ngrok
# Uso: ./run-all.sh

set -e

echo "🛑 Limpando processos antigos..."
pkill -f "ngrok.*3001" || true
pkill -f "hub.js" || true
sleep 2

echo "✓ Processos antigos parados"
echo ""

echo "🔑 Carregando token..."
export GATEWAY_TOKEN=$(grep -oP '(?<=GATEWAY_TOKEN=")[^"]*' .env.local 2>/dev/null || echo "bd8dfe394c36bc38...")
echo "✓ Token: ${GATEWAY_TOKEN:0:16}..."
echo ""

echo "🚀 Iniciando Hub..."
./run-hub.sh &
HUB_PID=$!
sleep 3

if ! kill -0 $HUB_PID 2>/dev/null; then
  echo "❌ Hub falhou ao iniciar"
  exit 1
fi

echo "✓ Hub rodando (PID: $HUB_PID)"
echo ""

echo "🔗 Iniciando túnel ngrok..."
nohup caffeinate -i bash -c 'while true; do ngrok http --url=https://underwent-gift-derby.ngrok-free.dev 3001; sleep 5; done' > /tmp/ngrok.log 2>&1 &
sleep 3

echo "✓ Túnel ngrok rodando"
echo ""

echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "✅ TUDO RODANDO!"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "📊 Dashboard:   http://localhost:3002"
echo "🔌 Hub Local:   http://localhost:3001"
echo "🌐 Hub Público: https://underwent-gift-derby.ngrok-free.dev"
echo ""
echo "⏹️  Para parar tudo: pkill -f 'ngrok\\|hub.js\\|caffeinate'"
echo ""
