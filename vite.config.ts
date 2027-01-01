import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
export default defineConfig({
  base: './',
  plugins: [react(), VitePWA({
    registerType: 'autoUpdate',
    includeAssets: ['icone-180.png'],
    workbox: { importScripts: ['notifs-sw.js'], globPatterns: ['**/*.{js,css,html,woff2,png,json}'] },
    manifest: {
      name: 'Prépa vélo', short_name: 'Prépa', description: "Plan d'entraînement, sorties, matériel et nutrition", lang: 'fr', display: 'standalone', orientation: 'portrait',
      start_url: './', scope: './', background_color: '#12263a', theme_color: '#12263a',
      icons: [{ src: 'icone-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icone-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
    },
  })],
})
