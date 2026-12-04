import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // '@/…' = client/src/…  (features import core code as '@/components/ui/index.jsx', '@/lib/store.jsx')
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // relative base so the same build works on the web AND inside Electron / Capacitor
  base: './',
  server: {
    port: 5173,
    proxy: {
      // all /api calls go to the Express server in dev — no CORS headaches
      '/api': `http://localhost:${process.env.API_PORT || 5000}`, // Mac: API_PORT=5050 (AirPlay takes 5000)
    },
  },
})
