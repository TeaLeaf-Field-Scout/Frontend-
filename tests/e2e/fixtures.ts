import type { test } from '@playwright/test'
import { createServer, type ViteDevServer } from 'vite'

export function registerTestServer(suite: typeof test, { fixtureAuth = false } = {}) {
  let server: ViteDevServer
  let origin: string

  suite.beforeAll(async () => {
    server = await createServer({
      define: { 'import.meta.env.VITE_DATA_SOURCE': JSON.stringify(fixtureAuth ? 'fixtures' : 'api') },
      server: { host: '127.0.0.1', port: 0, ws: false },
    })
    await server.listen()
    const address = server.httpServer?.address()
    if (!address || typeof address === 'string') throw new Error('Vite did not open a TCP port')
    origin = `http://127.0.0.1:${address.port}`
  })

  suite.afterAll(async () => {
    await server?.close()
  })

  return (pathname: string) => origin + pathname
}
