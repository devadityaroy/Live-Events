import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { middleware } from './server/feeds.js'
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'orbital-feeds',
      configureServer: middleware,
      configurePreviewServer: middleware,
    },
  ],
})
