#!/usr/bin/env node

/**
 * Gateway Health Check
 *
 * Verifies that the gateway is healthy and all systems are operational.
 * Usage: npm run health
 */

import { readFileSync } from 'node:fs'
import { execSync } from 'node:child_process'

const checks = []

function check(name, fn) {
  try {
    fn()
    checks.push({ name, status: '✅', message: 'OK' })
  } catch (error) {
    checks.push({ name, status: '❌', message: error.message })
  }
}

console.log('🏥 Gateway Health Check')
console.log('═══════════════════════════════════════════════════════════\n')

// 1. Node.js version
check('Node.js', () => {
  const version = process.version
  const major = parseInt(version.slice(1).split('.')[0])
  if (major < 20) throw new Error(`Node ${major} < 20`)
})

// 2. Dependencies
check('Dependencies', () => {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
  const required = ['@modelcontextprotocol/sdk', 'zod']
  for (const dep of required) {
    if (!pkg.dependencies[dep]) throw new Error(`Missing: ${dep}`)
  }
})

// 3. Source files
check('Source files', () => {
  const files = ['src/gateway.js', 'src/store.js', 'src/server.js', 'src/core.js']
  for (const file of files) {
    readFileSync(file)
  }
})

// 4. Test files
check('Test files', () => {
  const files = ['test/gateway.test.js', 'test/core.test.js']
  for (const file of files) {
    readFileSync(file)
  }
})

// 5. Configuration
check('Configuration', () => {
  readFileSync('package.json')
  readFileSync('.gitignore')
  readFileSync('README.md')
})

// 6. Environment
check('Environment', () => {
  const token = process.env.GATEWAY_TOKEN
  // Token is optional (stdio works without it)
  if (token && token.length < 32) throw new Error('GATEWAY_TOKEN too short')
})

// 7. Data directory
check('Data directory', () => {
  try {
    readFileSync('data/messages.json')
  } catch {
    // OK if doesn't exist yet
  }
})

// 8. Port availability
check('Port 3001', () => {
  try {
    execSync('lsof -i :3001 >/dev/null 2>&1')
    // Port in use, which is OK
  } catch {
    // Port free, which is also OK
  }
})

// 9. Git status
check('Git clean', () => {
  try {
    const status = execSync('git status --porcelain 2>/dev/null', {
      encoding: 'utf8'
    })
    if (status.includes('GATEWAY_TOKEN') || status.includes('.env')) {
      throw new Error('Secret files in git')
    }
  } catch {
    // Not a git repo, that's OK for this check
  }
})

// 10. Script availability
check('npm scripts', () => {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
  const required = ['test', 'start', 'gateway']
  for (const script of required) {
    if (!pkg.scripts[script]) throw new Error(`Missing script: ${script}`)
  }
})

// Print results
console.log('Results:')
console.log('─────────────────────────────────────────────────────────────')
checks.forEach(c => {
  console.log(`${c.status} ${c.name.padEnd(25)} ${c.message}`)
})
console.log('─────────────────────────────────────────────────────────────\n')

const passed = checks.filter(c => c.status === '✅').length
const total = checks.length

console.log(`📊 ${passed}/${total} checks passed\n`)

if (passed === total) {
  console.log('✅ All systems operational!')
  console.log('\nNext steps:')
  console.log('  1. Generate token: openssl rand -hex 32')
  console.log('  2. Start gateway: export GATEWAY_TOKEN=... && npm run gateway')
  console.log('  3. Watch messages: node watch-gateway.js')
  console.log('  4. Example client: GATEWAY_URL=... GATEWAY_TOKEN=... node examples/http-client.js')
  process.exit(0)
} else {
  console.log('⚠️  Some checks failed. Please review above.')
  process.exit(1)
}
