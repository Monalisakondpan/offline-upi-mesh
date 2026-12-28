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
      // The notification service accepts WebSockets from its own origin only. In
      // production the app and /ws share the gateway's origin; in development the
      // page is on :5180, so the proxy presents the backend's origin instead.
      '/ws': {
        target: backend,
        ws: true,
        changeOrigin: true,
        configure: (proxy) => proxy.on('proxyReqWs', (req) => req.setHeader('origin', backend)),
      },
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
    // The first test to open an admin page loads it lazily, charts included; on a
    // busy machine running all files in parallel that can pass the 5 s default.
    testTimeout: 15_000,
    include: ['src/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/test/**', 'src/**/*.test.{ts,tsx}', 'src/main.tsx'],
      reporter: ['text-summary', 'html'],
      // A floor, not a target: CI fails if coverage drops below it.
      thresholds: { lines: 85, functions: 80, branches: 75, statements: 85 },
    },
  },
})
