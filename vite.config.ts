/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
// GitHub Pages（プロジェクトページ https://<user>.github.io/nijitool/）向けの base は、
// ここでは固定せず `npm run build:pages`（`vite build --base=/nijitool/`）で指定する。
// `npm run dev`・`npm run build`・`npm run preview` はこれまで通り / のまま動く。
export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    exclude: ['**/node_modules/**', '**/tests/e2e/**'],
    setupFiles: ['./tests/setup.ts'],
  },
})
