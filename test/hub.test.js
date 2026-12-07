import { test } from 'node:test'
import assert from 'node:assert'
import { ProviderRegistry } from '../src/providers/registry.js'
import { sheetsProvider } from '../src/providers/sheets.js'
import { twitterProvider } from '../src/providers/twitter.js'
import * as store from '../src/store.js'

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

test('send_message with reply_to creates linked message', async () => {
  const msg1 = await store.sendMessage('muse', 'claude', 'Hello from test')
  const msg2Result = await store.sendMessage('claude', 'muse', 'Hi back from test', msg1.id)

  // Check the response directly
  assert(msg2Result.id, 'Should return message ID')

  // Verify by reading messages
  const pending = await store.listPending('muse')
  assert(pending.length > 0, 'Should have pending messages')

  // Verify the original message is in pending (unanswered)
  const originalInPending = pending.some(p => p.id === msg1.id)
  assert(!originalInPending, 'Original message should not be pending after reply')
})

test('list_pending shows messages without reply', async () => {
  const msg1 = await store.sendMessage('muse', 'claude', 'Question?')
  const pending = await store.listPending('claude')

  assert(pending.some(p => p.id === msg1.id))
  assert.strictEqual(pending[0].summary, 'Question?')
})

test('list_pending empty after reply with reply_to', async () => {
  const msg1 = await store.sendMessage('muse', 'claude', 'Need help?')
  await store.sendMessage('claude', 'muse', 'Got it', msg1.id)

  const pending = await store.listPending('claude')
  assert(!pending.some(p => p.id === msg1.id))
})
