import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { VitePWA } from 'vite-plugin-pwa'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { handleMediaApi, type ApiEnv } from './api/index.ts'

/** Serves /api/* (media lookups) from the dev and preview servers, using keys from .env.local. */
function mediaApi(env: ApiEnv): Plugin {
  const middleware = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!req.url || req.method !== 'GET') return next()
    const out = await handleMediaApi(req.url, env)
    res.statusCode = out.status
    res.setHeader('Content-Type', out.contentType)
    res.setHeader('Cache-Control', 'no-store')
    res.end(out.body)
  }
  return {
    name: 'media-api',
    configureServer(server) {
      server.middlewares.use('/api', middleware)
    },
    configurePreviewServer(server) {
      server.middlewares.use('/api', middleware)
    },
  }
}


/**
 * Installable app (PWA): manifest + a service worker that caches the app itself so it opens instantly and
 * offline. Only the app's own files are cached. /api lookups and Supabase sync always go to the network.
 * Fonts are cached as they're first used (precaching every language subset would add megabytes).
 */
const pwa = () =>
  VitePWA({
    registerType: 'autoUpdate',
    includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
    manifest: {
      name: 'Wormhole',
      short_name: 'Wormhole',
      description: 'Track what you watch, read, play and listen to.',
      id: '/',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      background_color: '#202729',
      theme_color: '#202729',
      icons: [
        { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    workbox: {
      globPatterns: ['**/*.{js,css,html,svg,png}'],
      navigateFallbackDenylist: [/^\/api/],
      runtimeCaching: [
        {
          urlPattern: ({ request, sameOrigin }) => sameOrigin && request.destination === 'font',
          handler: 'CacheFirst',
          options: { cacheName: 'fonts', expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 } },
        },
      ],
    },
  })
// `npm run build:single` produces one self-contained dist/index.html (used for the hosted preview).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '') as ApiEnv
  return {
    plugins: [react(), tailwindcss(), mediaApi(env), ...(mode === 'single' ? [viteSingleFile()] : [pwa()])],
  }
})
