/**
 * Dashboard - Local web panel (localhost:3002)
 * Shows messages, pending, hub status, tunnel status, and logs
 * No external dependencies, no authentication (localhost only)
 */

import { createServer } from 'node:http'
import { readFileSync, readFile, existsSync } from 'node:fs'
import { exec } from 'node:child_process'
import { resolve } from 'node:path'

const DASHBOARD_PORT = 3002
const MESSAGES_FILE = new URL('../data/messages.json', import.meta.url).pathname
const PENDING_FILE = new URL('../data/pending.json', import.meta.url).pathname
const LOGS_DIR = new URL('../logs', import.meta.url).pathname

const startTime = Date.now()
const toolsCount = 10 // sheets_read, sheets_preview, sheets_append, twitter_post, twitter_search_recent, twitter_profile, send_message, read_messages, list_messages, list_pending

async function getMessages() {
  try {
    const content = await new Promise((resolve, reject) => {
      readFile(MESSAGES_FILE, 'utf8', (err, data) => {
        if (err) reject(err)
        else resolve(data)
      })
    })
    return JSON.parse(content)
  } catch {
    return []
  }
}

async function getPending() {
  try {
    const content = await new Promise((resolve, reject) => {
      readFile(PENDING_FILE, 'utf8', (err, data) => {
        if (err) reject(err)
        else resolve(data)
      })
    })
    return JSON.parse(content)
  } catch {
    return { muse: [], claude: [] }
  }
}

async function getTunnelStatus() {
  return new Promise((resolve) => {
    exec('ps aux | grep ngrok | grep -v grep | head -1', (err, stdout) => {
      if (stdout && stdout.includes('ngrok')) {
        exec('curl -s http://127.0.0.1:4040/api/tunnels 2>/dev/null', (err, data) => {
          if (!err && data) {
            try {
              const tunnels = JSON.parse(data)
              const tunnel = tunnels.tunnels?.[0]
              if (tunnel) {
                resolve({
                  active: true,
                  url: tunnel.public_url,
                  protocol: tunnel.proto,
                  status: 'online'
                })
                return
              }
            } catch {}
          }
          resolve({ active: false, url: null, status: 'offline' })
        })
      } else {
        resolve({ active: false, url: null, status: 'offline' })
      }
    })
  })
}

async function getHubLogs() {
  try {
    if (!existsSync(LOGS_DIR)) return []

    return new Promise((resolve) => {
      exec(`ls -1t ${LOGS_DIR}/*.log 2>/dev/null | head -1`, (err, latestLog) => {
        if (err || !latestLog) {
          resolve([])
          return
        }

        const logFile = latestLog.trim()
        exec(`tail -20 "${logFile}" 2>/dev/null`, (err, data) => {
          if (err || !data) {
            resolve([])
            return
          }

          const lines = data.split('\n').filter(Boolean)
          resolve(lines)
        })
      })
    })
  } catch {
    return []
  }
}

async function getStatus() {
  const uptime = Math.floor((Date.now() - startTime) / 1000)
  const tunnel = await getTunnelStatus()
  const logs = await getHubLogs()

  return {
    hub: {
      port: 3001,
      uptime: `${Math.floor(uptime / 60)}m ${uptime % 60}s`,
      toolsCount: toolsCount,
      status: 'running'
    },
    tunnel: tunnel,
    logs: logs.slice(-10)
  }
}

async function handleRequest(req, res) {
  if (req.url === '/' && req.method === 'GET') {
    // Serve HTML dashboard
    const html = generateDashboardHTML()
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end(html)
    return
  }

  if (req.url === '/api/data' && req.method === 'GET') {
    // API endpoint: return all data
    const messages = await getMessages()
    const pending = await getPending()
    const status = await getStatus()

    const data = {
      messages: messages.slice(-50), // Last 50 messages
      pending: pending,
      status: status,
      timestamp: new Date().toISOString()
    }

    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(data))
    return
  }

  res.writeHead(404, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify({ error: 'Not Found' }))
}

function generateDashboardHTML() {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>MCP Hub Dashboard</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    body {
      font-family: 'Menlo', 'Monaco', 'Courier New', monospace;
      background: #0a0e27;
      color: #e0e6ed;
      line-height: 1.5;
    }

    .container {
      max-width: 1400px;
      margin: 0 auto;
      padding: 20px;
    }

    header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 30px;
      padding-bottom: 20px;
      border-bottom: 2px solid #2d3748;
    }

    h1 {
      font-size: 24px;
      font-weight: 600;
      color: #667eea;
    }

    .timestamp {
      font-size: 12px;
      color: #718096;
    }

    .refresh-status {
      font-size: 12px;
      color: #48bb78;
      animation: blink 1s infinite;
    }

    @keyframes blink {
      0%, 50%, 100% { opacity: 1; }
      25%, 75% { opacity: 0.5; }
    }

    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
      margin-bottom: 30px;
    }

    .grid.full {
      grid-template-columns: 1fr;
    }

    .card {
      background: #111624;
      border: 1px solid #2d3748;
      border-radius: 8px;
      padding: 20px;
      max-height: 500px;
      overflow-y: auto;
    }

    .card h2 {
      font-size: 14px;
      font-weight: 600;
      color: #667eea;
      margin-bottom: 15px;
      text-transform: uppercase;
      letter-spacing: 1px;
    }

    .status-badges {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
      margin-bottom: 15px;
    }

    .badge {
      display: inline-block;
      padding: 6px 12px;
      background: #2d3748;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 500;
      color: #cbd5e0;
    }

    .badge.active {
      background: rgba(72, 187, 120, 0.1);
      color: #48bb78;
      border: 1px solid #48bb78;
    }

    .badge.warning {
      background: rgba(237, 137, 54, 0.1);
      color: #ed8936;
      border: 1px solid #ed8936;
    }

    .badge.error {
      background: rgba(245, 101, 101, 0.1);
      color: #f56565;
      border: 1px solid #f56565;
    }

    .message-item {
      padding: 12px;
      margin-bottom: 10px;
      background: #1a202c;
      border-left: 3px solid #667eea;
      border-radius: 4px;
      font-size: 12px;
    }

    .message-item.read {
      opacity: 0.7;
      border-left-color: #718096;
    }

    .message-item.pending {
      border-left-color: #f6ad55;
    }

    .message-header {
      display: flex;
      justify-content: space-between;
      margin-bottom: 8px;
      font-size: 11px;
    }

    .message-time {
      color: #a0aec0;
    }

    .message-from-to {
      font-weight: 600;
      color: #48bb78;
    }

    .message-from-to.unread {
      color: #667eea;
    }

    .message-text {
      color: #cbd5e0;
      word-break: break-word;
    }

    .message-meta {
      font-size: 10px;
      color: #718096;
      margin-top: 6px;
    }

    .pending-item {
      padding: 10px;
      margin-bottom: 8px;
      background: rgba(237, 137, 54, 0.05);
      border-left: 2px solid #ed8936;
      border-radius: 4px;
      font-size: 11px;
    }

    .pending-item.old {
      background: rgba(245, 101, 101, 0.05);
      border-left-color: #f56565;
    }

    .pending-age {
      font-weight: 600;
      color: #f56565;
    }

    .log-line {
      padding: 8px;
      margin-bottom: 4px;
      background: #1a202c;
      border-radius: 4px;
      font-size: 10px;
      color: #a0aec0;
      font-family: 'Courier New', monospace;
      white-space: pre-wrap;
      word-break: break-all;
    }

    .empty {
      text-align: center;
      color: #718096;
      padding: 20px;
      font-size: 12px;
    }

    .scrollable {
      max-height: 400px;
      overflow-y: auto;
    }

    .scrollable::-webkit-scrollbar {
      width: 6px;
    }

    .scrollable::-webkit-scrollbar-track {
      background: #1a202c;
    }

    .scrollable::-webkit-scrollbar-thumb {
      background: #2d3748;
      border-radius: 3px;
    }

    .scrollable::-webkit-scrollbar-thumb:hover {
      background: #4a5568;
    }

    @media (max-width: 1024px) {
      .grid {
        grid-template-columns: 1fr;
      }
    }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <h1>📡 MCP Hub Dashboard</h1>
      <div>
        <div class="refresh-status">🟢 Live</div>
        <div class="timestamp" id="timestamp"></div>
      </div>
    </header>

    <div class="grid">
      <div class="card">
        <h2>🏗️ Hub Status</h2>
        <div class="status-badges" id="hub-status"></div>
      </div>

      <div class="card">
        <h2>🌐 Tunnel Status</h2>
        <div class="status-badges" id="tunnel-status"></div>
      </div>
    </div>

    <div class="grid full">
      <div class="card">
        <h2>📋 Messages</h2>
        <div class="scrollable" id="messages-list"></div>
      </div>
    </div>

    <div class="grid">
      <div class="card">
        <h2>⏳ Pending (No Reply)</h2>
        <div class="scrollable" id="pending-list"></div>
      </div>

      <div class="card">
        <h2>📜 Recent Logs</h2>
        <div class="scrollable" id="logs-list"></div>
      </div>
    </div>
  </div>

  <script>
    async function updateDashboard() {
      try {
        const response = await fetch('/api/data')
        const data = await response.json()

        // Update timestamp
        document.getElementById('timestamp').textContent =
          new Date(data.timestamp).toLocaleTimeString('pt-BR')

        // Update Hub Status
        const hubStatus = data.status.hub
        document.getElementById('hub-status').innerHTML = \`
          <span class="badge active">Port: \${hubStatus.port}</span>
          <span class="badge active">Uptime: \${hubStatus.uptime}</span>
          <span class="badge active">Tools: \${hubStatus.toolsCount}</span>
          <span class="badge active">Status: \${hubStatus.status}</span>
        \`

        // Update Tunnel Status
        const tunnel = data.status.tunnel
        const tunnelHtml = tunnel.active
          ? \`
            <span class="badge active">🟢 Active</span>
            <span class="badge"><strong>URL:</strong> \${tunnel.url}</span>
            <span class="badge">Protocol: \${tunnel.protocol}</span>
          \`
          : '<span class="badge error">🔴 Offline</span>'
        document.getElementById('tunnel-status').innerHTML = tunnelHtml

        // Update Messages
        const messagesList = document.getElementById('messages-list')
        if (data.messages.length === 0) {
          messagesList.innerHTML = '<div class="empty">No messages yet</div>'
        } else {
          messagesList.innerHTML = data.messages.map(msg => {
            const time = new Date(msg.timestamp).toLocaleTimeString('pt-BR')
            const isRead = msg.read
            const hasReply = msg.reply_to ? ' [reply to ' + msg.reply_to.slice(0, 8) + ']' : ''
            const from = msg.from ? msg.from.toUpperCase() : '?'
            const to = msg.to ? msg.to.toUpperCase() : '?'
            return \`
              <div class="message-item \${isRead ? 'read' : ''}\${msg.reply_to ? ' pending' : ''}"}>
                <div class="message-header">
                  <span class="message-time">\${time}</span>
                  <span class="message-from-to \${!isRead ? 'unread' : ''}">\${from} → \${to}</span>
                </div>
                <div class="message-text">\${msg.text}</div>
                \${hasReply ? '<div class="message-meta">' + hasReply + '</div>' : ''}
              </div>
            \`
          }).join('')
        }

        // Update Pending
        const pendingList = document.getElementById('pending-list')
        const allPending = [...(data.pending.muse || []), ...(data.pending.claude || [])]
        if (allPending.length === 0) {
          pendingList.innerHTML = '<div class="empty">All messages answered ✓</div>'
        } else {
          pendingList.innerHTML = allPending.map(p => {
            const isOld = p.age_minutes > 15
            const from = p.from ? p.from.toUpperCase() : '?'
            const to = p.to ? p.to.toUpperCase() : '?'
            return \`
              <div class="pending-item \${isOld ? 'old' : ''}">
                <div><strong>\${from} → \${to}</strong></div>
                <div>\${p.summary}</div>
                <div class="pending-age">\${isOld ? '🔴' : '⏱️'} \${p.age_minutes}m ago</div>
              </div>
            \`
          }).join('')
        }

        // Update Logs
        const logsList = document.getElementById('logs-list')
        if (data.status.logs.length === 0) {
          logsList.innerHTML = '<div class="empty">No logs</div>'
        } else {
          logsList.innerHTML = data.status.logs.map(line =>
            \`<div class="log-line">\${line}</div>\`
          ).join('')
        }
      } catch (e) {
        console.error('Update failed:', e)
      }
    }

    // Update immediately and then every 3 seconds
    updateDashboard()
    setInterval(updateDashboard, 3000)
  </script>
</body>
</html>`
}

function main() {
  const server = createServer(handleRequest)

  // Bind only to 127.0.0.1 (localhost)
  server.listen(DASHBOARD_PORT, '127.0.0.1', () => {
    console.log(`📊 Dashboard listening on http://127.0.0.1:${DASHBOARD_PORT}`)
    console.log('   Localhost only - not accessible from public networks')
  })

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`❌ Port ${DASHBOARD_PORT} is already in use`)
      process.exit(1)
    }
    throw err
  })
}

main()
