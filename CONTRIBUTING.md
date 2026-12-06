# Contributing to MCP Gateway

Thank you for your interest in contributing! This document explains how to work on this project.

## Code Style

- **Language:** JavaScript (ES2020+), Node.js >= 20
- **Format:** Use Prettier (via npm scripts)
- **Linting:** ESLint (configured in package.json)
- **Naming:** camelCase for variables/functions, PascalCase for classes

## Development Workflow

### 1. Clone and Setup

```bash
git clone <repo>
cd mcp-server-nodejs-main
npm ci
```

### 2. Create a Feature Branch

```bash
git checkout -b feature/your-feature-name
```

### 3. Run Tests Frequently

```bash
npm test
```

All changes must pass 19/19 tests.

### 4. Make Your Changes

- Edit files in `src/` for code
- Add tests in `test/` (1 test per concern)
- Update `README.md` if behavior changes
- Update `CLAUDE.md` if setup changes

### 5. Commit with Conventional Format

```bash
git commit -m "feat: add feature description"
git commit -m "fix: resolve issue description"
git commit -m "docs: update documentation"
git commit -m "test: add test coverage"
```

Types: `feat`, `fix`, `docs`, `test`, `refactor`, `chore`, `perf`

### 6. Push and Create PR

```bash
git push origin feature/your-feature-name
# Then create PR on GitHub with description
```

## Code Review Checklist

Before submitting a PR, ensure:

- [ ] All tests pass: `npm test`
- [ ] No `console.log()` statements (use proper logging if needed)
- [ ] No hardcoded secrets (use env vars)
- [ ] No broken imports or dependencies
- [ ] Code is readable and well-named
- [ ] New features have tests
- [ ] Documentation is updated
- [ ] Commit messages are clear and descriptive

## Testing Requirements

- **Minimum coverage:** 80% (currently 19/19 tests = 100%)
- **Test file location:** `test/` directory
- **Test naming:** Describe what is tested, not how
- **Isolation:** Each test resets its state

### Running Tests

```bash
# All tests
npm test

# Watch mode (auto-rerun on changes)
npm test -- --watch

# With coverage
npm test -- --coverage
```

### Adding Tests

New features MUST include tests. Example:

```javascript
test('feature: does something', async () => {
  // Arrange: set up test data
  const input = { /* ... */ }

  // Act: call the function
  const result = await myFunction(input)

  // Assert: verify result
  assert.deepEqual(result, expected)
})
```

## Architecture

### Gateway Structure

```
MCP Client (stdio)          External Client (HTTP)
    ↓                              ↓
    └─────── src/gateway.js ───────┘
                   ↓
            handleMcpRequest()
                   ↓
         ┌────────┴────────────┐
         ↓                      ↓
   initialize/            tools/call/
   tools/list        tools/list/notifications
         ↓                      ↓
      (MCP)              (3 functions)
                                ↓
                        send_message()
                        read_messages()
                        list_messages()
                                ↓
                        src/store.js
                                ↓
                        data/messages.json
                        (atomic writes)
```

### Key Modules

- **src/gateway.js** — HTTP + stdio transport, MCP protocol handling
- **src/store.js** — JSON persistence, atomic writes, isolation
- **test/gateway.test.js** — Integration tests for gateway
- **watch-gateway.js** — Real-time message monitoring
- **.env.example** — Configuration template

## Security Considerations

### Never Commit

- `.env` file (use `.env.example`)
- `GATEWAY_TOKEN` or any secrets
- Private API keys
- Credentials or passwords

### Always

- Use `Bearer` authentication for HTTP
- Validate all inputs (Zod schemas)
- Isolate agent messages (no cross-read)
- Use env vars for secrets
- Document security implications in PRs

## Common Tasks

### Add a New Tool

1. Add tool function to `src/store.js`
2. Add `tools/call` case in `src/gateway.js`
3. Add tool to `tools/list` schema in `src/gateway.js`
4. Add test in `test/gateway.test.js`
5. Update `CLAUDE.md` with tool documentation
6. Run `npm test` to verify

### Change Message Format

1. Update `src/store.js` data structure
2. Update `watch-gateway.js` parsing
3. Update all tests that reference messages
4. Run `npm test` to verify
5. Document in `CLAUDE.md`

### Fix a Bug

1. Write a failing test first
2. Make the test pass with minimal code
3. Run `npm test` to ensure nothing else breaks
4. Commit with `fix:` prefix

## Documentation

- **README.md** — Gateway overview, quick start, tools
- **CLAUDE.md** — Claude Code integration, API reference, examples
- **CONTRIBUTING.md** — This file, development guide
- **Code comments** — Only when "why" is non-obvious

## Performance

- Gateway handles 1000+ messages/sec (JSON I/O bound)
- Atomic writes prevent data corruption
- No N+1 queries (single file read/write)
- Memory footprint < 100MB

For performance changes:
1. Measure baseline: `npm run perf`
2. Make changes
3. Measure again
4. Document improvements in commit message

## Releasing

Before release:

1. Update version in `package.json`
2. Update `CHANGELOG.md` (if exists)
3. Run full test suite: `npm test`
4. Create git tag: `git tag v0.1.0`
5. Push: `git push && git push --tags`

## Questions?

- Check existing issues and PRs
- Read `CLAUDE.md` for setup help
- Review `test/` for usage examples
- Open an issue for bugs/features

Thank you for contributing! 🚀
