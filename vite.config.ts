import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// base: './' — работает на GitHub Pages при любом имени репозитория
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      // Update checks run at employee sign-in so an open order form is never reloaded mid-edit.
      registerType: 'prompt',
      includeAssets: ['icons/*.png'],
      manifest: {
        name: 'Ювелирика',
        short_name: 'Ювелирика',
        lang: 'ru',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#F3F4F1',
        theme_color: '#0E4D4A',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: 'index.html',
        // Cache small shell assets on install. Hashed scripts are cached as they
        // are actually opened, so the service worker does not download every screen
        // over a slow VPN immediately after the first visit.
        globPatterns: ['**/*.{html,css,svg,png,webmanifest}'],
        runtimeCaching: [{
          urlPattern: ({ request, url }) => request.destination === 'script' && url.origin === self.location.origin,
          handler: 'CacheFirst',
          options: {
            cacheName: 'yuvelirika-app-scripts',
            expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 30 },
          },
        }],
      },
    }),
  ],
})
