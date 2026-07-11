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
  app.use(enforce.HTTPS({
    trustProtoHeader: true,
  }));
}
app.use(compression());

// ---------------------------------------------------------------------------
// API router
// ---------------------------------------------------------------------------
// Mounted BEFORE the SPA fallback so /api/* never falls through to the SPA.
// The FH6 encoder is a Vite-emitted CJS bundle built from the same TypeScript
// sources the SPA uses, keeping a single source of truth for the mangle /
// base64 encoding pipeline. It is lazily loaded so `require` errors during
// boot (e.g. missing build artifact in dev) are surfaced per-request with a
// clear 500 rather than crashing the whole process.
const apiRouter = express.Router();
apiRouter.use(express.json({ limit: '256kb' }));

let fh6Encoder = null;
let fh6EncoderLoadError = null;
function loadFh6Encoder() {
  if (fh6Encoder) return fh6Encoder;
  try {
    // eslint-disable-next-line global-require, import/no-unresolved
    fh6Encoder = require('./docs/api/fh6-encoder.cjs');
    return fh6Encoder;
  } catch (err) {
    fh6EncoderLoadError = err;
    return null;
  }
}

function parseUnit(value) {
  if (!value) return 'Metric';
  const normalized = String(value).toLowerCase();
  if (normalized === 'imperial' || normalized === 'i') return 'Imperial';
  if (normalized === 'metric' || normalized === 'm') return 'Metric';
  return null;
}

function absoluteBaseUrl(req) {
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const host = req.headers.host;
  return host ? `${proto}://${host}` : '';
}

apiRouter.post('/formatter/forza/horizon6/:version/encode', (req, res) => {
  const encoder = loadFh6Encoder();
  if (!encoder) {
    return res.status(500).json({
      error: 'encoder_unavailable',
      message: 'FH6 encoder bundle is not available on the server.',
      detail: fh6EncoderLoadError ? String(fh6EncoderLoadError.message || fh6EncoderLoadError) : undefined,
    });
  }

  const { version } = req.params;
  if (!encoder.isKnownVersion(version)) {
    return res.status(404).json({
      error: 'unknown_version',
      message: `Unknown FH6 version "${version}".`,
      knownVersions: encoder.getKnownVersions(),
    });
  }

  const unit = parseUnit(req.query.unit || (req.body && req.body.unit));
  if (unit === null) {
    return res.status(400).json({
      error: 'invalid_unit',
      message: 'Unit must be "metric" or "imperial".',
    });
  }

  // Accept either `{ tune: {...} }` or the raw setup at the request root, so
  // the calling tool can pick whichever shape is most convenient.
  const payload = req.body && Object.prototype.hasOwnProperty.call(req.body, 'tune') &&
    Object.prototype.hasOwnProperty.call(req.body, 'build')
    ? req.body
    : (req.body && req.body.tuneSetup) || req.body;

  try {
    const result = encoder.encodeFH6(payload, {
      version,
      unit,
      baseUrl: absoluteBaseUrl(req),
    });
    return res.status(200).json(result);
  } catch (err) {
    if (err && err.name === 'ValidationError') {
      return res.status(400).json({
        error: 'validation_failed',
        message: err.message,
        issues: err.issues,
      });
    }
    // eslint-disable-next-line no-console
    console.error('FH6 encode error:', err);
    return res.status(500).json({ error: 'internal_error', message: 'Failed to encode FH6 payload.' });
  }
});

// Reject other methods on the encode endpoint with a clear 405.
apiRouter.all('/formatter/forza/horizon6/:version/encode', (req, res) => {
  res.set('Allow', 'POST');
  res.status(405).json({ error: 'method_not_allowed', message: 'Only POST is supported.' });
});

app.use('/api', apiRouter);

// ---------------------------------------------------------------------------
// Static SPA
// ---------------------------------------------------------------------------
app.use('/', staticMiddleware);
app.use('/optn.club', staticMiddleware);
app.use(spaMiddleware);
// app.get('*', (req, res) =>
//   res.sendFile(path.join(__dirname, '/docs/index.html'))
// );

const port = process.env.PORT || 8080;
app.listen(port, () => console.info(`Express server listening on port ${port}.`));
