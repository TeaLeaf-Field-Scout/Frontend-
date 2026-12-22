import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ command, isPreview, mode: viteMode }) => {
  const mode = command === 'serve' && !isPreview ? process.env.VITE_ANALYTICS_MODE : undefined
  const target = mode === 'local' ? process.env.ANALYTICS_PROXY_TARGET : undefined
  if (mode === 'local' && (!target || !/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(target) || Number(target.split(':').at(-1)) > 65535)) {
    throw new Error('ANALYTICS_PROXY_TARGET must be a loopback HTTP origin with a port.')
  }
  return {
    server: target ? { host: '127.0.0.1', proxy: { '/api/v1/analytics/': target, '/api/v1/local-auth/': target } } : undefined,
    base: viteMode === 'github-pages' ? '/Frontend-/' : './',
    define: { 'import.meta.env.VITE_ANALYTICS_MODE': JSON.stringify(mode ?? '') },
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
  }
})
