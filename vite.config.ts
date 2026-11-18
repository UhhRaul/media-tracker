import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { handleMediaApi, type ApiEnv } from './server/mediaApi.ts'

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

// `npm run build:single` produces one self-contained dist/index.html (used for the hosted preview).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '') as ApiEnv
  return {
    plugins: [react(), tailwindcss(), mediaApi(env), ...(mode === 'single' ? [viteSingleFile()] : [])],
  }
})
