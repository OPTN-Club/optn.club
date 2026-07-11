import { resolve } from 'path';

import { defineConfig } from 'vite';

/**
 * Standalone Vite config that bundles the server-side API entry point into a
 * self-contained CommonJS file consumed by `server.js` at runtime.
 *
 * Output: `docs/api/fh6-encoder.cjs`
 *
 * Runs as a second `vite build --config vite.api.config.ts` after the SPA
 * build (see `package.json` "build" script). This keeps a single source of
 * truth for the encoding pipeline (shared TypeScript with the SPA) while
 * letting the plain-CJS Express server `require()` it.
 */
export default defineConfig({
  // Disable copying of the `public/` directory — this is a server bundle, not
  // a web app, and we don't want static assets duplicated into `docs/api/`.
  publicDir: false,
  ssr: {
    // Bundle lz-string into the CJS output so the server has no extra runtime
    // dependencies beyond what's already in `dependencies`.
    noExternal: ['lz-string'],
    // Keep Express as a runtime require. It is already in `dependencies`
    // for `server.js`, so the bundle shouldn't ship its own copy.
    external: ['express'],
  },
  build: {
    // Do NOT wipe the SPA output; the API bundle is emitted alongside it.
    emptyOutDir: false,
    outDir: 'docs/api',
    // Matches .nvmrc and package.json "engines" (Node 24). The bundle only
    // ever runs on our own Heroku dyno, so esbuild can emit modern syntax
    // directly without any down-levelling.
    target: 'node24',
    ssr: resolve(__dirname, 'src/api/index.ts'),
    minify: false,
    sourcemap: false,
    rollupOptions: {
      external: ['express'],
      output: {
        format: 'cjs',
        exports: 'named',
        entryFileNames: 'fh6-encoder.cjs',
      },
    },
  },
});
