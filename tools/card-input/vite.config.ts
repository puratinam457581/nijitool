import path from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { cardInputApiPlugin } from './server/apiPlugin.ts'

const here = path.dirname(fileURLToPath(import.meta.url))

// ローカル専用のカード入力ページ。本番ビルドはしない（npm run input で起動するだけ）
export default defineConfig({
  root: here,
  server: {
    port: 5174,
    strictPort: true,
    open: true,
  },
  plugins: [react(), tailwindcss(), cardInputApiPlugin()],
})
