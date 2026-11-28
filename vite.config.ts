import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { preserveReadingHistory } from './src/engine/readingHistory'
import { renderStaticReader } from './src/components/StaticReader'

let staticBase = './'

export default defineConfig({
  plugins: [react(), {
    name: 'static-reading-edition',
    configResolved(config) { staticBase = config.base },
    transformIndexHtml(html, { chunk }) {
      // Vite regenerates the module tag at build time. Restore the identity
      // of this HTML entry for startup checks and resource diagnostics.
      if (chunk) {
        const entry = 'src="' + staticBase + chunk.fileName + '"'
        html = html.replace(entry, 'id="reader-entry" ' + entry)
      }
      return html.replace('<!-- static reader -->', () => renderStaticReader(staticBase))
        .replace('/* reading history */ (() => {})', () => '(' + preserveReadingHistory.toString() + ')')
    },
  }],
  base: process.env.VITE_BASE_PATH || '/two-blades-two-paths/',
})
