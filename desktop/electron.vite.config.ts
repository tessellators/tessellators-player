import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'

// The strict CSP in index.html blocks the dev server's inline React-refresh preamble,
// so it is dropped while serving and kept in every build.
const devCsp = (): Plugin => ({
  name: 'dev-csp',
  apply: 'serve',
  transformIndexHtml: (html) => html.replace(/<meta\s+http-equiv="Content-Security-Policy"[\s\S]*?\/>/, '')
})

export default defineConfig({
  main: {
    build: { outDir: 'out/main' }
  },
  preload: {
    build: {
      outDir: 'out/preload',
      // sandboxed preload scripts must be CommonJS
      rollupOptions: { output: { format: 'cjs', entryFileNames: '[name].cjs' } }
    }
  },
  renderer: {
    root: resolve('src/renderer'),
    build: {
      outDir: 'out/renderer',
      // electron-vite leaves builds unminified; the renderer is the bulk of the code
      minify: true,
      rollupOptions: { input: resolve('src/renderer/index.html') }
    },
    plugins: [react(), devCsp()]
  }
})
