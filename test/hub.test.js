import { test } from 'node:test'
import assert from 'node:assert'
import { ProviderRegistry } from '../src/providers/registry.js'
import { sheetsProvider } from '../src/providers/sheets.js'
import { twitterProvider } from '../src/providers/twitter.js'

test('registry: register and retrieve providers', () => {
  const registry = new ProviderRegistry()
  registry.register('sheets', sheetsProvider)
  registry.register('twitter', twitterProvider)

  const enabled = registry.getEnabledProviders()
  assert.strictEqual(enabled.length, 2)
  assert.strictEqual(enabled[0].name, 'sheets')
  assert.strictEqual(enabled[1].name, 'twitter')
})

test('registry: get all tools from providers', () => {
  const registry = new ProviderRegistry()
  registry.register('sheets', sheetsProvider)
  registry.register('twitter', twitterProvider)

  const tools = registry.getAllTools()
  assert(tools.length > 0)

  const sheetsTools = tools.filter(t => t._provider === 'sheets')
  assert(sheetsTools.length >= 3) // sheets_read, sheets_preview, sheets_append

  const twitterTools = tools.filter(t => t._provider === 'twitter')
  assert(twitterTools.length >= 3) // twitter_post, twitter_search_recent, twitter_profile
})

test('registry: find tool by name', () => {
  const registry = new ProviderRegistry()
  registry.register('sheets', sheetsProvider)
  registry.register('twitter', twitterProvider)

  const sheetsRead = registry.findTool('sheets_read')
  assert(sheetsRead)
  assert.strictEqual(sheetsRead._provider, 'sheets')

  const twitterPost = registry.findTool('twitter_post')
  assert(twitterPost)
  assert.strictEqual(twitterPost._provider, 'twitter')
})

test('registry: not found tool returns null', () => {
  const registry = new ProviderRegistry()
  registry.register('sheets', sheetsProvider)

  const tool = registry.findTool('nonexistent_tool')
  assert.strictEqual(tool, null)
})

test('twitter: mock mode returns results', async () => {
  process.env.TWITTER_MODE = 'mock'
  const result = await twitterProvider.call('twitter_search_recent', {
    query: 'mcp',
    limit: 2
  })

  assert(result.results)
  assert.strictEqual(result.results.length, 2)
  assert.strictEqual(result.mode, 'mock')
})

test('twitter: mock post creates new post', async () => {
  process.env.TWITTER_MODE = 'mock'
  process.env.ALLOW_WRITE = 'true'
  const result = await twitterProvider.call('twitter_post', {
    text: 'Hello from MCP'
  })

  assert(result.id)
  assert.strictEqual(result.text, 'Hello from MCP')
  assert.strictEqual(result.mode, 'mock')
  delete process.env.ALLOW_WRITE
})

test('twitter: profile returns mock data', async () => {
  process.env.TWITTER_MODE = 'mock'
  const result = await twitterProvider.call('twitter_profile', {
    username: 'claude'
  })

  assert.strictEqual(result.username, 'claude')
  assert.strictEqual(result.mode, 'mock')
})
