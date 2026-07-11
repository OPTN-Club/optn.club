/**
 * Barrel entry for the server-side API bundle.
 *
 * Bundled to `docs/api/fh6-encoder.cjs` by `vite.api.config.ts` and consumed
 * by `server.js` at runtime. Exposes both:
 *
 * - `encodeFH6` and friends — the pure encoder / validator.
 * - `createFh6Router` — an Express router factory for HTTP mounting.
 *
 * Keep this file exports-only. Any new API modules should be re-exported
 * from here.
 */

export * from './fh6-encoder';
export * from './fh6-encoder.router';
