import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'

// The API (GapCorePlatformBackend) runs on :8080; proxying keeps it same-origin,
// so the HttpOnly session cookie works without CORS. In Docker, point it at the
// API container (API_PROXY_TARGET=http://gapcore-api-dev:8080).
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://localhost:8080'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    proxy: { '/api': apiTarget },
    // Bind-mounted Windows folders don't deliver file events into the container.
    watch: process.env.VITE_POLL ? { usePolling: true, interval: 300 } : undefined,
  },
  preview: {
    proxy: { '/api': apiTarget },
  },
})
