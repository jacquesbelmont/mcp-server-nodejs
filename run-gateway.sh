#!/bin/bash

# Load environment from .env
set -a
source .env
set +a

echo "🔑 Token carregado: ${GATEWAY_TOKEN:0:16}..."
echo "📡 Iniciando Gateway MCP..."
echo ""

npm run gateway
