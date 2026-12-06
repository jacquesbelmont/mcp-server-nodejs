import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import * as store from './store.js'
import { createServer } from 'node:http'

const GATEWAY_PORT = process.env.GATEWAY_PORT || 3001
const GATEWAY_TOKEN = process.env.GATEWAY_TOKEN

const agentSchema = z.enum(['muse', 'claude'])
const textSchema = z.string().min(1).max(4000)

const server = new McpServer({ name: 'muse-claude-gateway', version: '0.1.0' })

server.tool(
  'send_message',
  'Send a message from one agent to another',
  {
    from: agentSchema,
    to: agentSchema,
    text: textSchema
  },
  async (args) => {
    try {
      if (args.from === args.to) {
        throw new Error('from and to must be different')
      }
      const result = await store.sendMessage(args.from, args.to, args.text)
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

server.tool(
  'read_messages',
  'Read messages addressed to this agent and mark them as read',
  {
    for: agentSchema,
    since_id: z.string().optional()
  },
  async (args) => {
    try {
      const messages = await store.readMessagesFor(args.for, args.since_id)
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(messages)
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

server.tool(
  'list_messages',
  'List recent messages without marking as read',
  {
    limit: z.number().int().min(1).max(100).optional()
  },
  async (args) => {
    try {
      const messages = await store.listMessages(args.limit || 20)
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(messages)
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

async function handleHttpRequest(req, res) {
  if (req.url === '/mcp' && req.method === 'POST') {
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

        // Notifications (sem id) respondem HTTP 202 vazio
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

    req.on('error', (e) => {
      res.writeHead(500, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: e.message }))
    })
  } else {
    res.writeHead(404, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ error: 'Not Found' }))
  }
}

async function handleMcpRequest(request) {
  const { jsonrpc, id, method, params } = request

  if (method === 'initialize') {
    const clientProtocolVersion = params?.protocolVersion || '2024-11-05'
    return {
      jsonrpc,
      id,
      result: {
        protocolVersion: clientProtocolVersion,
        capabilities: {
          tools: {}
        },
        serverInfo: {
          name: 'muse-claude-gateway',
          version: '0.1.0'
        }
      }
    }
  }

  // Notificações são tratadas no handler HTTP (202 vazio)
  if (method?.startsWith('notifications/')) {
    return {}
  }

  if (method === 'tools/list') {
    return {
      jsonrpc,
      id,
      result: {
        tools: [
          {
            name: 'send_message',
            description: 'Send a message from one agent to another',
            inputSchema: {
              type: 'object',
              properties: {
                from: {
                  type: 'string',
                  enum: ['muse', 'claude'],
                  description: 'Sender agent'
                },
                to: {
                  type: 'string',
                  enum: ['muse', 'claude'],
                  description: 'Recipient agent'
                },
                text: {
                  type: 'string',
                  description: 'Message text (1-4000 characters)',
                  minLength: 1,
                  maxLength: 4000
                }
              },
              required: ['from', 'to', 'text']
            }
          },
          {
            name: 'read_messages',
            description: 'Read unread messages addressed to this agent and mark them as read',
            inputSchema: {
              type: 'object',
              properties: {
                for: {
                  type: 'string',
                  enum: ['muse', 'claude'],
                  description: 'Agent to read messages for'
                },
                since_id: {
                  type: 'string',
                  description: 'Optional message ID to filter from'
                }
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
                limit: {
                  type: 'number',
                  description: 'Max messages to return (1-100, default 20)',
                  minimum: 1,
                  maximum: 100
                }
              }
            }
          }
        ]
      }
    }
  }

  if (method === 'tools/call') {
    const { name, arguments: args } = params

    switch (name) {
      case 'send_message': {
        try {
          if (args.from === args.to) {
            throw new Error('from and to must be different')
          }
          const result = await store.sendMessage(args.from, args.to, args.text)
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

      case 'read_messages': {
        try {
          const messages = await store.readMessagesFor(
            args.for,
            args.since_id
          )
          return {
            jsonrpc,
            id,
            result: {
              content: [{ type: 'text', text: JSON.stringify(messages) }]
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

      case 'list_messages': {
        try {
          const messages = await store.listMessages(args.limit || 20)
          return {
            jsonrpc,
            id,
            result: {
              content: [{ type: 'text', text: JSON.stringify(messages) }]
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

      default:
        return {
          jsonrpc,
          id,
          error: { code: -32601, message: 'Tool not found' }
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
  if (!GATEWAY_TOKEN) {
    console.error('⚠️  GATEWAY_TOKEN not set. HTTP server will NOT start.')
    console.error('Generate token: openssl rand -hex 32')
    console.error('Set: export GATEWAY_TOKEN="<token>"')
    console.error('\nStarting stdio transport only...')

    await server.connect(new StdioServerTransport())
  } else {
    const httpServer = createServer(handleHttpRequest)

    httpServer.listen(GATEWAY_PORT, () => {
      console.log(
        `🌐 Gateway HTTP server listening on port ${GATEWAY_PORT} with Bearer authentication`
      )
    })

    console.log(`📡 Starting stdio transport and HTTP transport...`)
    await server.connect(new StdioServerTransport())
  }
}

main().catch(console.error)
