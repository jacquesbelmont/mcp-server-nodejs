#!/usr/bin/env node

import { readFileSync, watchFile } from 'node:fs'
import { resolve } from 'node:path'

const messagesFile = resolve('./data/messages.json')
let lastCount = 0

function showMessages() {
  try {
    const content = readFileSync(messagesFile, 'utf8')
    const messages = JSON.parse(content)

    if (messages.length > lastCount) {
      const newMessages = messages.slice(lastCount)
      newMessages.forEach((msg) => {
        const time = msg.timestamp.replace('T', ' ').replace('Z', '')
        const from = msg.from.toUpperCase()
        const to = msg.to.toUpperCase()
        console.log(`[${time}] ${from} → ${to}`)
        console.log(`  📝 ${msg.text}`)
        console.log('')
      })
      lastCount = messages.length
    }
  } catch (e) {
    // Ignore parse errors during transition
  }
}

console.log('📡 Gateway Message Watcher')
console.log('Press Ctrl+C to stop')
console.log('═══════════════════════════════════════════════════════════\n')

// Initial display
showMessages()

// Watch for file changes
watchFile(messagesFile, { interval: 2000 }, () => {
  showMessages()
})
