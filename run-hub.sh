#!/bin/bash

# Load environment from .env
set -a
source .env
set +a

echo "🔑 Token carregado: ${GATEWAY_TOKEN:0:16}..."
echo "📡 Iniciando Hub MCP..."
echo "   Porta: $HUB_PORT"
echo "   Providers: $HUB_PROVIDERS"
echo ""

npm run hub
