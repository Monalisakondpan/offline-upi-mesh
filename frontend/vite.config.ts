/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The dev server forwards API and WebSocket calls to the gateway, so the browser
// talks to one origin (no CORS) exactly as it does in production.
// Port 5180: 5173 and 4200 are taken by another project on this machine.
const backend = process.env.BACKEND_URL ?? 'http://localhost:8088'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5180,
    strictPort: true,
    proxy: {
      '/api': { target: backend, changeOrigin: true },
      '/ws': { target: backend, ws: true, changeOrigin: true },
    },
  },
  preview: { port: 5181, strictPort: true },
  test: {
    globals: true,
    environment: 'jsdom',
    unstubGlobals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    restoreMocks: true,
  },
})
