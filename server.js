const path = require('path');

const compression = require('compression');
const express = require('express');
const enforce = require('express-sslify');

const app = express();

const staticMiddleware = express.static(path.join(__dirname, '/docs'));
const spaMiddleware = (req, res) => {
  res.sendFile(path.join(__dirname, '/docs/index.html'));
};

app.set('x-powered-by', false);
if (process.env.NODE_ENV !== 'development') {
  app.use(enforce.HTTPS({ trustProtoHeader: true }));
}
app.use(compression());

// ---------------------------------------------------------------------------
// API router
// ---------------------------------------------------------------------------
// The router is defined in TypeScript under `src/api/` and bundled to
// `docs/api/fh6-encoder.cjs` by `vite.api.config.ts` (Express stays external).
// Loaded lazily so a missing build artifact surfaces as a per-request 500
// rather than a boot crash — see the fallback handler below.
let apiBundle = null;
let apiBundleLoadError = null;
try {
  // eslint-disable-next-line global-require, import/no-unresolved
  apiBundle = require('./docs/api/fh6-encoder.cjs');
} catch (err) {
  apiBundleLoadError = err;
}

if (apiBundle && typeof apiBundle.createFh6Router === 'function') {
  app.use('/api', apiBundle.createFh6Router());
} else {
  app.use('/api', (req, res) => {
    res.status(500).json({
      error: 'encoder_unavailable',
      message: 'FH6 encoder bundle is not available on the server.',
      detail: apiBundleLoadError ? String(apiBundleLoadError.message || apiBundleLoadError) : 'createFh6Router export missing',
    });
  });
}

// ---------------------------------------------------------------------------
// Static SPA
// ---------------------------------------------------------------------------
app.use('/', staticMiddleware);
app.use('/optn.club', staticMiddleware);
app.use(spaMiddleware);

const port = process.env.PORT || 8080;
app.listen(port, () => console.info(`Express server listening on port ${port}.`));
