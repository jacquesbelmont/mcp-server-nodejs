# 📦 Guia de Versionamento

Este projeto segue [Semantic Versioning](https://semver.org/) (MAJOR.MINOR.PATCH).

## Versões Disponíveis

```bash
# Ver todas as versões
git tag -l

# Ver descrição de cada versão
git tag -l -n1
```

### Releases Públicas

| Versão | Data | Status | Link |
|--------|------|--------|------|
| v0.2.0 | 2026-12-08 | ✅ Atual | [Release](https://github.com/jacquesbelmont/mcp-server-nodejs/releases/tag/v0.2.0) |
| v0.1.0 | 2026-12-07 | 📦 Anterior | [Release](https://github.com/jacquesbelmont/mcp-server-nodejs/releases/tag/v0.1.0) |

---

## Como Voltar para uma Versão Anterior

### Opção 1: Checkout Direto (Recomendado para testes)

```bash
# Ver a versão específica sem perder main
git checkout tags/v0.1.0
npm ci
npm start

# Voltar para main depois
git checkout main
```

### Opção 2: Criar um Branch para Hotfix

```bash
# Criar branch a partir de uma versão
git checkout -b hotfix/v0.1.0-patch tags/v0.1.0

# Fazer suas mudanças
git add .
git commit -m "hotfix: corrige bug em v0.1.0"

# Push para GitHub
git push origin hotfix/v0.1.0-patch

# Depois voltar para main
git checkout main
git pull origin main
```

### Opção 3: Revert de Commits Específicos

```bash
# Se você está em main e quer desfazer um commit
git revert <commit-hash>

# Exemplo:
git revert ba34b6c

# Depois fazer push
git push origin main
```

---

## Como Criar Novas Versões

### Processo de Release

```bash
# 1. Garantir que tudo está commitado
git status

# 2. Atualizar version no package.json
# Editar: package.json -> "version": "0.3.0"

# 3. Atualizar CHANGELOG.md
# Adicionar seção para a nova versão com as mudanças

# 4. Commitar as mudanças
git add package.json CHANGELOG.md
git commit -m "release: v0.3.0 - [descrição breve]"

# 5. Criar tag anotada
git tag -a v0.3.0 -m "Release v0.3.0: [descrição completa]"

# 6. Push para GitHub
git push origin main
git push origin --tags

# 7. Criar Release no GitHub (opcional)
gh release create v0.3.0 --generate-notes
```

### Exemplo Completo

```bash
# Versão 0.3.0: Adicionar autenticação OAuth

git add package.json CHANGELOG.md
git commit -m "release: v0.3.0 - OAuth2 authentication + rate limiting

## Features
- OAuth2 integration with Google + GitHub
- Rate limiting per token
- Token refresh automation

## Fixes
- Security: Proper credential handling
- Performance: Caching improvements"

git tag -a v0.3.0 -m "Release v0.3.0: OAuth2 authentication

This release adds OAuth2 support for secure authentication.

## What's New
- Google OAuth2 login
- GitHub OAuth2 login  
- Automatic token refresh
- Rate limiting (100 req/min)

## Migration
Existing token-based auth still works. OAuth2 is optional.

## Security
- Tokens now rotated every 24h
- Credentials never logged
- SSL/TLS enforced"

git push origin main --tags
```

---

## Estrutura de Versão

### MAJOR (0 → 1)
- Breaking changes na API
- Rewrite significativo do core
- Exemplo: MCP protocol v1 → v2

### MINOR (0.1 → 0.2)
- Novas funcionalidades
- Melhorias funcionais
- Bugs corrigidos
- Exemplo: Adicionar novo provider, melhorar dashboard

### PATCH (0.1.0 → 0.1.1)
- Pequenos bug fixes
- Hotfixes de produção
- Melhorias de documentação
- Exemplo: Fix de um erro de validação

---

## Branches Estratégicos

```
main
  ├── Sempre deve estar em um estado stable/release
  ├── Tags de versão são criadas aqui
  └── Protegido (force push apenas em emergências)

develop (opcional)
  ├── Integração de features
  └── Branch para staging

feature/xxx
  ├── Novas funcionalidades
  ├── Branch a partir de develop
  └── PR para develop

hotfix/v0.1.0-patch
  ├── Correções urgentes
  ├── Branch a partir de uma tag
  └── PR para main
```

---

## Checklist de Release

- [ ] Todos os testes passando (`npm test`)
- [ ] CHANGELOG.md atualizado
- [ ] package.json com nova versão
- [ ] Commits estão no main
- [ ] Tag criada com mensagem descritiva
- [ ] Push feito com `git push origin --tags`
- [ ] Release criada no GitHub (opcional)
- [ ] Anúncio em changelog/documentação

---

## Como Resgatar uma Versão Antiga se der Ruim

```bash
# Se você fez push de uma versão ruim, ainda pode recuperar

# 1. Listar versões
git tag

# 2. Voltar para a anterior
git reset --hard v0.1.0
git push origin main --force-with-lease

# 3. Ou desfazer o último commit
git revert HEAD
git push origin main
```

---

## Versionamento Semântico em Português

| Versão | Significado | Exemplo |
|--------|-------------|---------|
| **MAJOR** | Incompatível com versões anteriores | 0.0.0 → **1**.0.0 |
| **MINOR** | Novas funcionalidades (backward-compatible) | 0.**1**.0 → 0.**2**.0 |
| **PATCH** | Correções de bugs (backward-compatible) | 0.1.**0** → 0.1.**1** |

---

## Roadmap de Versões Planejadas

```
v0.2.0 ✅ (Atual)
  └─ E2E completo, comunicação bidirecional, persistência

v0.3.0 (Próxima)
  └─ OAuth2, rate limiting, autenticação estruturada

v0.4.0
  └─ Suporte a múltiplos providers (Slack, Jira)

v0.5.0
  └─ Resources para dados em tempo real

v1.0.0
  └─ Release production-ready com documentação completa
```

---

## Referências

- [Semantic Versioning](https://semver.org/spec/v2.0.0.html)
- [Keep a Changelog](https://keepachangelog.com/en/1.0.0/)
- [Git Tagging](https://git-scm.com/book/en/v2/Git-Basics-Tagging)
- [GitHub Releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases)
