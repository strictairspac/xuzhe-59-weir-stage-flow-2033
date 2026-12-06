import { defineConfig } from 'vite'
import framework from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [framework()],
  server: {
    host: true,
  },
  preview: {
    host: true,
  },
})
