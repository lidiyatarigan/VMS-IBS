import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  plugins: [react()],

  // Base URL frontend melalui Nginx Proxy
  base: '/vms/',

  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },

  // server: {
  //   host: '0.0.0.0',
  //   port: 5173,
  //   strictPort: true,

  //   // Agar bisa diakses melalui reverse proxy
  //   allowedHosts: true,

  //   watch: {
  //     usePolling: true,
  //     interval: 100,
  //   },

  //   // Konfigurasi Hot Module Replacement
  //   hmr: {
  //     protocol: 'ws',
  //     host: 'domainkamu.com',
  //     clientPort: 443,
  //   },
  // },
})
