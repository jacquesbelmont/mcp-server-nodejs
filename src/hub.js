/**
 * MCP Hub
 * Central gateway supporting multiple providers
 * Transports: stdio (local) + HTTP (remote)
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { createServer } from 'node:http'
import { z } from 'zod'
import { appendFileSync, mkdirSync, existsSync } from 'node:fs'
import { ProviderRegistry } from './providers/registry.js'
import { sheetsProvider } from './providers/sheets.js'
import { twitterProvider } from './providers/twitter.js'
import * as messageStore from './store.js'
import { mockStore } from './core.js'

const HUB_PORT = process.env.HUB_PORT || 3001
const GATEWAY_TOKEN = process.env.GATEWAY_TOKEN
const ALLOW_WRITE = process.env.ALLOW_WRITE === 'true'

// Setup logging
const logsDir = new URL('../logs', import.meta.url).pathname
const logFile = `${logsDir}/hub.log`
if (!existsSync(logsDir)) mkdirSync(logsDir, { recursive: true })

function log(msg) {
  const timestamp = new Date().toISOString()
  const line = `[${timestamp}] ${msg}`
  appendFileSync(logFile, line + '\n')
}

// Providers to enable
const ENABLED_PROVIDERS = (process.env.HUB_PROVIDERS || 'sheets').split(',').map(p => p.trim())

const registry = new ProviderRegistry()

// Sheet data store (for SheetsProvider)
const sheetStore = mockStore(new URL('../data/demo.json', import.meta.url).pathname)

// Register providers based on enabled list
function initProviders() {
  if (ENABLED_PROVIDERS.includes('sheets')) {
    registry.register('sheets', sheetsProvider)
  }
  if (ENABLED_PROVIDERS.includes('twitter')) {
    registry.register('twitter', twitterProvider)
  }
}

const server = new McpServer({ name: 'mcp-hub', version: '0.1.0' })

// Tool: list all tools from all providers
server.tool('tools_list_all', 'List all available tools from all providers', {}, async () => {
  const tools = registry.getAllTools()
  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify(tools)
      }
    ]
  }
})

// Generic tool handler
server.tool(
  'hub_call',
  'Call a tool from any provider',
  {
    name: z.string(),
    arguments: z.record(z.any())
  },
  async (args) => {
    try {
      const tool = registry.findTool(args.name)
      if (!tool) {
        throw new Error(`Tool not found: ${args.name}`)
      }

      // Pass context to provider
      const context = { store, allowWrite: ALLOW_WRITE }
      const result = await registry.callTool(args.name, args.arguments, context)

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result)
          }
        ]
      }
    } catch (e) {
      return {
        isError: true,
        content: [{ type: 'text', text: e.message }]
      }
    }
  }
)

// Message tools (gateway compatibility)
server.tool(
  'send_message',
  'Send a message between agents',
  {
    to: z.enum(['muse', 'claude']),
    text: z.string().min(1).max(4000),
    reply_to: z.string().uuid().optional(),
    from: z.enum(['muse', 'claude']).optional() // Optional but defaults to 'claude'
  },
  async (args) => {
    try {
      const from = args.from ?? 'claude' // Default to 'claude' if undefined or null

      log(`DEBUG: args.from=${args.from}, final from=${from}`)

      if (from === args.to) {
        throw new Error('from and to must be different')
      }

      log(`📤 send_message: ${from} → ${args.to} (${args.text.substring(0, 50)}...)${args.reply_to ? ` [reply_to: ${args.reply_to}]` : ''}`)
      const result = await messageStore.sendMessage(from, args.to, args.text, args.reply_to)
      log(`✅ Message sent: ${result.id}`)
      return {
        content: [{ type: 'text', text: JSON.stringify(result) }]
      }
    } catch (e) {
      log(`❌ send_message error: ${e.message}`)
      return {
        isError: true,
        content: [{ type: 'text', text: e.message }]
      }
    }
  }
)

server.tool(
  'read_messages',
  'Read messages for an agent',
  {
    for: z.enum(['muse', 'claude']),
    since_id: z.string().optional()
  },
  async (args) => {
    try {
      const messages = await messageStore.readMessagesFor(args.for, args.since_id)
      return {
        content: [{ type: 'text', text: JSON.stringify(messages) }]
      }
    } catch (e) {
      return {
        isError: true,
        content: [{ type: 'text', text: e.message }]
      }
    }
  }
)

server.tool(
  'list_messages',
  'List recent messages',
  {
    limit: z.number().int().min(1).max(100).optional()
  },
  async (args) => {
    try {
      const messages = await messageStore.listMessages(args.limit || 20)
      return {
        content: [{ type: 'text', text: JSON.stringify(messages) }]
      }
    } catch (e) {
      return {
        isError: true,
        content: [{ type: 'text', text: e.message }]
      }
    }
  }
)

server.tool(
  'list_pending',
  'List pending messages (no reply yet)',
  {
    for: z.enum(['muse', 'claude'])
  },
  async (args) => {
    try {
      const pending = await messageStore.listPending(args.for)
      return {
        content: [{ type: 'text', text: JSON.stringify(pending) }]
      }
    } catch (e) {
      return {
        isError: true,
        content: [{ type: 'text', text: e.message }]
      }
    }
  }
)

// HTTP handler
async function handleHttpRequest(req, res) {
  if (req.url === '/mcp' && req.method === 'POST') {
    // Check auth
    const authHeader = req.headers.authorization
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.writeHead(401, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: 'Unauthorized' }))
      return
    }

    const token = authHeader.slice(7)
    if (!GATEWAY_TOKEN || token !== GATEWAY_TOKEN) {
      res.writeHead(401, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: 'Unauthorized' }))
      return
    }

    let body = ''
    req.on('data', (chunk) => {
      body += chunk.toString()
    })

    req.on('end', async () => {
      try {
        const request = JSON.parse(body)

        // Notifications (no id) → 202
        if (!request.id && request.method?.startsWith('notifications/')) {
          res.writeHead(202)
          res.end()
          return
        }

        const response = await handleMcpRequest(request)
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(response))
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: e.message }))
      }
    })
  } else {
    res.writeHead(404, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ error: 'Not Found' }))
  }
}

async function handleMcpRequest(request) {
  const { jsonrpc, id, method, params } = request

  // Initialize
  if (method === 'initialize') {
    const clientVersion = params?.protocolVersion || '2024-11-05'
    return {
      jsonrpc,
      id,
      result: {
        protocolVersion: clientVersion,
        capabilities: { tools: {} },
        serverInfo: { name: 'mcp-hub', version: '0.1.0' }
      }
    }
  }

  // Notifications
  if (method?.startsWith('notifications/')) {
    return {}
  }

  // tools/list
  if (method === 'tools/list') {
    const providerTools = registry.getAllTools()

    // Include message tools + provider tools
    const allTools = [
      {
        name: 'send_message',
        description: 'Send a message between agents',
        inputSchema: {
          type: 'object',
          properties: {
            from: { type: 'string', enum: ['muse', 'claude'] },
            to: { type: 'string', enum: ['muse', 'claude'] },
            text: { type: 'string', minLength: 1, maxLength: 4000 }
          },
          required: ['from', 'to', 'text']
        }
      },
      {
        name: 'read_messages',
        description: 'Read unread messages addressed to an agent and mark as read',
        inputSchema: {
          type: 'object',
          properties: {
            for: { type: 'string', enum: ['muse', 'claude'] },
            since_id: { type: 'string' }
          },
          required: ['for']
        }
      },
      {
        name: 'list_messages',
        description: 'List recent messages without marking as read',
        inputSchema: {
          type: 'object',
          properties: {
            limit: { type: 'number', minimum: 1, maximum: 100 }
          }
        }
      },
      {
        name: 'list_pending',
        description: 'List messages without a reply (pending)',
        inputSchema: {
          type: 'object',
          properties: {
            for: { type: 'string', enum: ['muse', 'claude'] }
          },
          required: ['for']
        }
      },
      ...providerTools
    ]

    return {
      jsonrpc,
      id,
      result: { tools: allTools }
    }
  }

  // tools/call
  if (method === 'tools/call') {
    const { name, arguments: args } = params
    try {
      let result

      // Handle message tools (not in registry)
      if (name === 'send_message') {
        result = await messageStore.sendMessage(args.from, args.to, args.text, args.reply_to)
      } else if (name === 'read_messages') {
        result = await messageStore.readMessagesFor(args.for, args.since_id)
      } else if (name === 'list_messages') {
        result = await messageStore.listMessages(args.limit || 20)
      } else if (name === 'list_pending') {
        result = await messageStore.listPending(args.for)
      } else {
        // Handle provider tools via registry
        const context = { store: sheetStore, allowWrite: ALLOW_WRITE }
        result = await registry.callTool(name, args, context)
      }

      return {
        jsonrpc,
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(result) }]
        }
      }
    } catch (e) {
      return {
        jsonrpc,
        id,
        error: { code: -32603, message: e.message }
      }
    }
  }

  return {
    jsonrpc,
    id,
    error: { code: -32600, message: 'Invalid Request' }
  }
}

async function main() {
  log('🚀 Hub starting...')
  initProviders()

  const enabled = Array.from(registry.providers.keys())
  const msg = `📡 MCP Hub starting with providers: ${enabled.join(', ')}`
  console.log(msg)
  log(msg)

  if (!GATEWAY_TOKEN) {
    console.error('⚠️  GATEWAY_TOKEN not set. HTTP server will NOT start.')
    log('⚠️  GATEWAY_TOKEN not set')
  } else {
    const httpServer = createServer(handleHttpRequest)
    httpServer.listen(HUB_PORT, () => {
      const httpMsg = `🌐 Hub HTTP listening on port ${HUB_PORT}`
      console.log(httpMsg)
      log(httpMsg)
    })
  }

  console.log('📡 Starting stdio transport...')
  log('📡 Starting stdio transport...')
  await server.connect(new StdioServerTransport())
}

main().catch((err) => {
  console.error(err)
  log(`💥 Fatal error: ${err.message}`)
})
