#!/usr/bin/env node

/**
 * Example HTTP Client for MCP Gateway
 *
 * This demonstrates how to connect to the gateway via HTTP with Bearer auth.
 * Usage: GATEWAY_URL=http://localhost:3001/mcp GATEWAY_TOKEN=... node examples/http-client.js
 */

const GATEWAY_URL = process.env.GATEWAY_URL || 'http://localhost:3001/mcp'
const GATEWAY_TOKEN = process.env.GATEWAY_TOKEN

if (!GATEWAY_TOKEN) {
  console.error('❌ GATEWAY_TOKEN env var not set')
  console.error('   export GATEWAY_TOKEN="..."')
  process.exit(1)
}

class GatewayClient {
  constructor(url, token) {
    this.url = url
    this.token = token
    this.requestId = 0
  }

  async request(method, params = {}) {
    this.requestId++
    const payload = {
      jsonrpc: '2.0',
      id: this.requestId,
      method,
      params
    }

    try {
      const response = await fetch(this.url, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      })

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`)
      }

      const result = await response.json()

      if (result.error) {
        throw new Error(`JSON-RPC Error: ${result.error.message}`)
      }

      return result.result
    } catch (error) {
      console.error(`❌ Request failed: ${error.message}`)
      throw error
    }
  }

  async initialize(protocolVersion = '2024-11-05') {
    console.log(`📡 Initializing with protocol version: ${protocolVersion}`)
    const result = await this.request('initialize', {
      protocolVersion,
      capabilities: {},
      clientInfo: { name: 'example-client', version: '1.0' }
    })
    console.log(`✅ Initialized: ${result.serverInfo.name} v${result.serverInfo.version}`)
    return result
  }

  async listTools() {
    console.log('📋 Listing available tools...')
    const result = await this.request('tools/list')
    result.tools.forEach(tool => {
      console.log(`   • ${tool.name}: ${tool.description}`)
    })
    return result
  }

  async sendMessage(from, to, text) {
    console.log(`📤 Sending message from ${from} to ${to}`)
    const result = await this.request('tools/call', {
      name: 'send_message',
      arguments: { from, to, text }
    })
    const payload = JSON.parse(result.content[0].text)
    console.log(`✅ Message sent (ID: ${payload.id})`)
    return payload
  }

  async readMessages(agent, sinceId = null) {
    console.log(`📬 Reading messages for ${agent}${sinceId ? ` since ${sinceId}` : ''}`)
    const result = await this.request('tools/call', {
      name: 'read_messages',
      arguments: { for: agent, ...(sinceId && { since_id: sinceId }) }
    })
    const messages = JSON.parse(result.content[0].text)
    console.log(`✅ Read ${messages.length} message(s)`)
    messages.forEach(msg => {
      console.log(`   [${msg.timestamp}] ${msg.from} → ${msg.to}: ${msg.text}`)
    })
    return messages
  }

  async listMessages(limit = 20) {
    console.log(`📋 Listing last ${limit} messages`)
    const result = await this.request('tools/call', {
      name: 'list_messages',
      arguments: { limit }
    })
    const messages = JSON.parse(result.content[0].text)
    console.log(`✅ Listed ${messages.length} message(s)`)
    messages.forEach(msg => {
      console.log(`   [${msg.timestamp}] ${msg.from} → ${msg.to}: ${msg.text}`)
    })
    return messages
  }
}

async function main() {
  const client = new GatewayClient(GATEWAY_URL, GATEWAY_TOKEN)

  try {
    console.log('═══════════════════════════════════════════════════════════')
    console.log('🌐 Gateway HTTP Client Example')
    console.log('═══════════════════════════════════════════════════════════')
    console.log('')

    // 1. Initialize
    await client.initialize('2024-11-05')
    console.log('')

    // 2. List tools
    await client.listTools()
    console.log('')

    // 3. Send a message
    await client.sendMessage('muse', 'claude', 'Hello from example client!')
    console.log('')

    // 4. Read messages
    await client.readMessages('claude')
    console.log('')

    // 5. List all messages
    await client.listMessages(10)
    console.log('')

    console.log('═══════════════════════════════════════════════════════════')
    console.log('✅ Example completed successfully!')
    console.log('═══════════════════════════════════════════════════════════')
  } catch (error) {
    console.error('❌ Example failed:', error.message)
    process.exit(1)
  }
}

main()
