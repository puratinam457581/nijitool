import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

const url = 'http://localhost:5174/'
const configFile = fileURLToPath(new URL('./vite.config.ts', import.meta.url))

async function isCardInputRunning() {
  try {
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(1500) })
    return response.ok && (await response.text()).includes('<title>NIJITOOL カード入力</title>')
  } catch {
    return false
  }
}

async function launch() {
  // Tell the shortcut to open the existing server in the default browser.
  if (await isCardInputRunning()) return 10

  const { createServer } = await import('vite')
  const server = await createServer({ configFile })
  try {
    await server.listen()
    server.printUrls()
  } catch (error) {
    await server.close()
    if (error.code !== 'EADDRINUSE' && error.message !== 'Port 5174 is already in use') throw error

    // A second launch may claim the port before its page starts responding.
    for (let attempt = 0; attempt < 4; attempt++) {
      if (await isCardInputRunning()) return 10
      await delay(250)
    }
    throw new Error('Port 5174 is in use by another service. Close that service and try this shortcut again.')
  }
}

try {
  process.exitCode = await launch() ?? 0
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
