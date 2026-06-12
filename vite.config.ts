import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/trade-journal-web/' : '/',
  plugins: [react()],
  resolve: {
    alias: {
      '@renderer': path.resolve(__dirname, './src'),
    },
  },
  server: {
    proxy: {
      '/api/stock': {
        target: 'https://push2.eastmoney.com',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/stock/, '/api/qt/ulist.np/get'),
        headers: { Referer: 'https://quote.eastmoney.com/' },
      },
    },
  },
}))
