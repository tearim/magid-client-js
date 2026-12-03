import { defineConfig } from 'vitest/config'
import appPackage from './package.json'
// not in client-core's exports map, so read from node_modules
import corePackage from './node_modules/@magiden/client-core/package.json'

// The versions the options dialog shows (src/versions.d.ts), taken from the packages at build time.
const versions = {
  __APP_VERSION__: JSON.stringify(appPackage.version),
  __CORE_VERSION__: JSON.stringify(corePackage.version),
}

// `vite build` builds the full app (dist/). `vite build --mode embed` builds the embeddable Magid as one ES module
// (dist-embed/magid-embed.js; its CSS is inlined and injected by mountMagid).
export default defineConfig(({ mode }) => ({
  define: versions,
  ...(mode === 'embed' && {
    build: {
      outDir: 'dist-embed',
      emptyOutDir: true,
      lib: { entry: 'src/index.ts', formats: ['es'], fileName: () => 'magid-embed.js' },
    },
  }),
  test: {
    environment: 'jsdom',
  },
}))
