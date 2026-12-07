/**
 * Muse Agent - Remote AI agent that connects to Hub via HTTP
 * Reads messages, responds with reply_to linking
 * Runs independently and auto-replies to Claude
 */

const HUB_URL = process.env.HUB_URL || 'http://127.0.0.1:3001/mcp'
const GATEWAY_TOKEN = process.env.GATEWAY_TOKEN
const POLL_INTERVAL = 5000 // Check for messages every 5 seconds

if (!GATEWAY_TOKEN) {
  console.error('❌ GATEWAY_TOKEN not set')
  console.error('Set: export GATEWAY_TOKEN=...')
  process.exit(1)
}

class MuseAgent {
  constructor() {
    this.lastMessageId = null
    this.isRunning = false
  }

  async connect() {
    this.isRunning = true
    console.log('✅ Muse connected to Hub')
    this.startPolling()
  }

  startPolling() {
    setInterval(() => this.checkMessages(), POLL_INTERVAL)
  }

  async callTool(name, args) {
    try {
      const response = await fetch(HUB_URL, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${GATEWAY_TOKEN}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: { name, arguments: args }
        })
      })

      if (!response.ok) {
        return null
      }

      const data = await response.json()
      if (data.result) {
        return JSON.parse(data.result.content[0].text)
      }
      return null
    } catch (e) {
      return null
    }
  }

  async checkMessages() {
    if (!this.isRunning) return

    try {
      const messages = await this.callTool('read_messages', {
        for: 'muse',
        since_id: this.lastMessageId
      })

      if (!messages || !Array.isArray(messages)) {
        return
      }

      for (const msg of messages) {
        await this.respondToMessage(msg)
        this.lastMessageId = msg.id
      }
    } catch (e) {
      // Silently handle errors
    }
  }

  async respondToMessage(msg) {
    const replyText = this.generateReply(msg.text)

    try {
      await this.callTool('send_message', {
        from: 'muse',
        to: msg.from,
        text: replyText,
        reply_to: msg.id
      })

      console.log(`📨 Muse replied to ${msg.from}: "${replyText.substring(0, 50)}..."`)
    } catch (e) {
      // Silently handle errors
    }
  }

  generateReply(text) {
    if (text.includes('?')) {
      return '✅ Got your question. Processing...'
    }
    if (text.includes('Teste') || text.includes('test')) {
      return '🎉 Test received! Dashboard looks great.'
    }
    if (text.includes('dashboard')) {
      return '📊 Dashboard is live and working perfectly!'
    }
    return '👍 Message received and acknowledged.'
  }
}

const agent = new MuseAgent()

process.on('SIGINT', () => {
  console.log('\n👋 Muse shutting down...')
  agent.isRunning = false
  process.exit(0)
})

console.log('🤖 Muse Agent starting...')
await agent.connect()
