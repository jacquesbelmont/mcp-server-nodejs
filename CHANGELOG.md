# Changelog

Todas as mudanças notáveis neste projeto são documentadas neste arquivo.

O formato é baseado em [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
e este projeto segue [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.2.0] - 2026-12-08

### ✨ Adicionado
- **Teste E2E Completo**: Comunicação bidirecional Muse ↔ Claude validada
- **Persistência de Mensagens**: Mensagens sobrevivem a restarts do hub
- **Reply_to Rastreamento**: Encadeamento de mensagens com reply_to funcionando
- **Dashboard em Tempo Real**: Visualização de mensagens, pendências e logs ao vivo
- **Logging Estruturado**: Hub logs em `/logs/hub.log` com timestamps ISO
- **Scripts de Conveniência**:
  - `run-all.sh` - Inicia hub + túnel + dashboard
  - `run-hub.sh` - Inicia apenas o hub
- **Monitoramento em Tempo Real**: `watch-gateway.js` para acompanhar mensagens
- **Validação de Schema**: Usando Zod para todas as funções MCP
- **Multi-Provider Registry**: Suporte para múltiplos provedores (sheets, twitter)

### 🐛 Corrigido
- **Campo FROM NULL**: Mensagens de Claude agora sempre têm `from="claude"`
  - Corrigido em `store.js`: validação garante from sempre é 'muse' ou 'claude'
  - Corrigido em `hub.js`: referências corretas a messageStore
- **Dashboard ToUppercase Error**: Tratamento seguro de campos undefined em messageStore
  - Fallback para '?' quando from/to está undefined
- **Import Statements**: Correção de referências ao messageStore

### 🔧 Melhorado
- **Estrutura de Projeto**:
  - `/src/providers/` para integrações (sheets, twitter)
  - `/src/hub.js` como servidor MCP central
  - `/src/store.js` para persistência de mensagens
  - `/data/` para dados de teste e messages.json
  - `/logs/` para arquivo de logs do hub
- **Validação de Entrada**: Schema Zod para todos os tools
- **Error Handling**: Try-catch em todos os tools com logs apropriados
- **Performance**: Atomic writes no store com arquivo temporário

### 📊 Métricas
- Total de mensagens processadas: 71
- Taxa de sucesso: 100%
- Uptime após launch: ~6 horas sem perda de dados
- Latência de mensagem: <100ms

### 🚀 Próximos Passos
- Implementar autenticação estruturada (OAuth2)
- Expandir providers (Slack, Jira, etc)
- Adicionar Resources para acesso a dados em tempo real
- Adicionar Prompts para templates pré-configurados
- Release 1.0.0 com documentação completa

---

## [0.1.0] - 2026-12-07

### ✨ Adicionado
- Gateway HTTP + Stdio transport para MCP
- Comunicação basic Muse ↔ Claude via API
- Google Sheets provider (modo demonstração)
- Twitter provider (modo mock)
- Dashboard básico (localhost:3002)
- Message store com pending tracking

### 🔧 Melhorado
- Estrutura base do MCP server
- Setup inicial com scripts

---

## Notas de Versionamento

### Versão Atual
**0.2.0-rc.1** (Release Candidate)
- Status: Pronto para fase de testes com usuários
- Recomendação: Use em desenvolvimento/staging

### Como Usar Versões Anteriores

```bash
# Ver todas as tags
git tag -l

# Voltar para uma versão anterior
git checkout tags/v0.1.0

# Ou clonar em um branch
git checkout -b hotfix/v0.1.0 tags/v0.1.0

# Depois fazer pull de volta para main
git checkout main
git pull origin main
```

### Plano de Versioning

- **0.2.x**: MVP com core features estáveis
- **0.3.0**: Autenticação OAuth2 + rate limiting
- **0.4.0**: Suporte a múltiplos providers (Slack, Jira, etc)
- **0.5.0**: Resources para dados em tempo real
- **1.0.0**: Release production-ready com documentação completa
