import { rm } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const rootDir = path.dirname(fileURLToPath(import.meta.url))
const docsDir = path.resolve(rootDir, 'docs')

/** Drop only the previous React bundle so hashed chunks do not pile up. */
function cleanUi(): Plugin {
  return {
    name: 'rt-clean-ui',
    apply: 'build',
    async buildStart() {
      await rm(path.join(docsDir, 'ui'), { recursive: true, force: true })
    },
  }
}

/**
 * Legacy style.css stays a static file. It is loaded in the `legacy` layer,
 * declared before Astryx, so Astryx rules do not restyle the old markup.
 * Injected after Vite's HTML pass so the @import is not copied into the bundle.
 */
function legacyCss(): Plugin {
  const block = `<style>
@layer reset, legacy, astryx-base, astryx-theme;
@import url("./style.css") layer(legacy);
@layer legacy {
  #rt-legacy { color-scheme: normal; }
}
</style>`
  return {
    name: 'rt-legacy-css',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        let out = html.replace(/<head>/, `<head>\n${block}`)
        // Vite hoists the module entry into <head>. Put it back after the legacy scripts
        // so the built page matches web/index.html (the module stays deferred either way).
        const moduleTag = out.match(/<script type="module"[^>]*\bsrc="[^"]*"[^>]*>\s*<\/script>\s*/)
        if (moduleTag && moduleTag[0].includes('/ui/main.js')) {
          out = out.replace(moduleTag[0], '')
          out = out.replace('<div id="rt-react">', `${moduleTag[0].trim()}\n<div id="rt-react">`)
        }
        out = out.replace(/<script\s+src=/g, '<script src=')
        if (ctx.bundle) out = '<!-- Generated from web/index.html by `npm run build`. -->\n' + out
        return out
      },
    },
  }
}

export default defineConfig(({ command }) => ({
  root: path.resolve(rootDir, 'web'),
  base: './',
  publicDir: command === 'serve' ? docsDir : false,
  appType: 'mpa',
  plugins: [react(), cleanUi(), legacyCss()],
  server: {
    watch: { ignored: ['**/docs/data/**'] },
  },
  build: {
    outDir: docsDir,
    emptyOutDir: false,
    copyPublicDir: false,
    // CSS imported by the lazy UI chunk must not become a render-blocking <link> in index.html.
    cssCodeSplit: true,
    // A modulepreload link would fetch the React chunk before the loader's idle wait.
    modulePreload: false,
    rollupOptions: {
      output: {
        entryFileNames: 'ui/main.js',
        chunkFileNames: 'ui/[name]-[hash].js',
        assetFileNames: 'ui/[name]-[hash][extname]',
      },
    },
  },
}))
