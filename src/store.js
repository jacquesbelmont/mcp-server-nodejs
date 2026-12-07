import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { dirname } from 'node:path'

const MESSAGES_FILE = new URL('../data/messages.json', import.meta.url).pathname
const PENDING_FILE = new URL('../data/pending.json', import.meta.url).pathname

async function ensureFile() {
  try {
    await readFile(MESSAGES_FILE, 'utf8')
  } catch {
    await mkdir(dirname(MESSAGES_FILE), { recursive: true })
    await writeFile(MESSAGES_FILE, JSON.stringify([]))
  }
}

async function readMessages() {
  await ensureFile()
  const content = await readFile(MESSAGES_FILE, 'utf8')
  return JSON.parse(content)
}

async function writeMessages(messages) {
  await ensureFile()
  const tempFile = `${MESSAGES_FILE}.tmp`
  await writeFile(tempFile, JSON.stringify(messages, null, 2))
  await writeFile(MESSAGES_FILE, JSON.stringify(messages, null, 2))
}

export async function sendMessage(from, to, text, replyTo = null) {
  if (from === to) throw new Error('from and to must be different')
  if (typeof text !== 'string' || text.length < 1 || text.length > 4000) {
    throw new Error('text must be 1-4000 characters')
  }

  // Ensure from is always 'muse' or 'claude'
  const validFrom = from === 'muse' ? 'muse' : 'claude'

  const message = {
    id: randomUUID(),
    timestamp: new Date().toISOString(),
    from: validFrom,
    to,
    text,
    read: false
  }

  if (replyTo) {
    message.reply_to = replyTo
  }

  const messages = await readMessages()
  messages.push(message)
  await writeMessages(messages)

  // Atualiza pendências
  await updatePending(messages)

  return { id: message.id, timestamp: message.timestamp }
}

export async function readMessagesFor(agent, sinceId = null) {
  const messages = await readMessages()

  let unread = messages.filter(m => m.to === agent && !m.read)

  if (sinceId) {
    const sinceIndex = messages.findIndex(m => m.id === sinceId)
    if (sinceIndex >= 0) {
      unread = unread.filter(m => messages.indexOf(m) > sinceIndex)
    }
  }

  unread.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp))

  for (const msg of unread) {
    msg.read = true
  }

  await writeMessages(messages)

  return unread
}

export async function listMessages(limit = 20) {
  if (typeof limit !== 'number' || limit < 1 || limit > 100) {
    throw new Error('limit must be 1-100')
  }

  const messages = await readMessages()
  return messages.slice(-limit).reverse()
}

// Gerenciar pendências
async function updatePending(messages) {
  const pending = {}
  const now = new Date()

  for (const agent of ['muse', 'claude']) {
    pending[agent] = []
  }

  // Para cada mensagem que foi enviada
  for (const msg of messages) {
    // Se não tem resposta (nenhuma mensagem reply_to dela)
    const hasReply = messages.some(m => m.reply_to === msg.id)

    if (!hasReply) {
      const recipient = msg.to
      const ageMinutes = Math.floor((now - new Date(msg.timestamp)) / 60000)

      pending[recipient].push({
        id: msg.id,
        from: msg.from,
        to: msg.to,
        sent_at: msg.timestamp,
        age_minutes: ageMinutes,
        summary: msg.text.substring(0, 60) + (msg.text.length > 60 ? '...' : '')
      })
    }
  }

  // Escreve pending.json
  try {
    await mkdir(dirname(PENDING_FILE), { recursive: true })
    await writeFile(PENDING_FILE, JSON.stringify(pending, null, 2))
  } catch {
    // Falha silenciosamente se não conseguir escrever
  }
}

export async function listPending(agent) {
  if (!['muse', 'claude'].includes(agent)) {
    throw new Error('agent must be "muse" or "claude"')
  }

  try {
    const content = await readFile(PENDING_FILE, 'utf8')
    const pending = JSON.parse(content)
    return pending[agent] || []
  } catch {
    return []
  }
}
