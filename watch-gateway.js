#!/usr/bin/env node

import { readFileSync, watchFile } from 'node:fs'
import { resolve } from 'node:path'

const messagesFile = resolve('./data/messages.json')
const pendingFile = resolve('./data/pending.json')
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
        const replyTo = msg.reply_to ? ` [reply to ${msg.reply_to.slice(0, 8)}]` : ''
        console.log(`[${time}] ${from} → ${to}${replyTo}`)
        console.log(`  📝 ${msg.text}`)
        console.log('')
      })
      lastCount = messages.length
    }
  } catch (e) {
    // Ignore parse errors during transition
  }
}

function showPending() {
  try {
    const content = readFileSync(pendingFile, 'utf8')
    const pending = JSON.parse(content)

    let hasPending = false
    for (const [agent, messages] of Object.entries(pending)) {
      if (messages.length > 0) {
        if (!hasPending) {
          console.log('\n⏳ PENDÊNCIAS (sem resposta):')
          console.log('═══════════════════════════════════════════════════════════')
          hasPending = true
        }
        console.log(`\n  ${agent.toUpperCase()} está esperando:`)
        messages.forEach((msg) => {
          const urgent = msg.age_minutes > 15 ? '🔴' : '⏱️'
          console.log(`    ${urgent} ${msg.summary} (${msg.age_minutes}m ago, de ${msg.from})`)
        })
      }
    }
    if (hasPending) {
      console.log('\n═══════════════════════════════════════════════════════════')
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
showPending()

// Watch for file changes
watchFile(messagesFile, { interval: 2000 }, () => {
  showMessages()
})

watchFile(pendingFile, { interval: 5000 }, () => {
  console.clear()
  console.log('📡 Gateway Message Watcher')
  console.log('Press Ctrl+C to stop')
  console.log('═══════════════════════════════════════════════════════════\n')
  showMessages()
  showPending()
})
