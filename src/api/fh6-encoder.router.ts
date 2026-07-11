/**
 * Express router for the FH6 encode endpoint.
 *
 * Kept separate from `fh6-encoder.ts` so that module stays framework-free
 * (data in → string out) and reusable outside of Express. This file is the
 * thin HTTP glue: request parsing, error mapping, and response shaping.
 *
 * Bundled to `docs/api/fh6-encoder.cjs` together with the encoder and
 * consumed by `server.js` at runtime. Express is marked external in the
 * SSR build so the bundle stays lean and reuses the copy already installed
 * for the server itself.
 */

import { json, type NextFunction, type Request, type Response, Router } from 'express';

import {
  DecodeError,
  decodeFH6,
  encodeFH6,
  getKnownVersions,
  isKnownVersion,
  ValidationError,
} from './fh6-encoder';
import { openApiSpec } from './openapi';

import type { GlobalUnit } from '../lib/types';

export interface CreateFh6RouterOptions {
  /** Max JSON body size accepted by the router. Defaults to `256kb`. */
  bodyLimit?: string;
}

/**
 * Build a fresh Express router for the FH6 encode endpoint.
 *
 * Owns the full FH6 subtree so it can be mounted at any prefix (typically
 * `/api`) without server-side path juggling. Return value is a new Router
 * instance on every call, which keeps tests independent.
 */
export function createFh6Router(options: CreateFh6RouterOptions = {}): Router {
  const router = Router();
  const bodyLimit = options.bodyLimit ?? '256kb';

  router.use(json({ limit: bodyLimit }));

  router.post('/formatter/forza/horizon6/:version/encode', encodeHandler);
  router.post('/formatter/forza/horizon6/:version/decode', decodeHandler);
  router.get('/openapi.json', openApiHandler);

  // Reject other methods on each endpoint with a clear 405 and Allow header.
  router.all('/formatter/forza/horizon6/:version/encode', methodNotAllowed('POST'));
  router.all('/formatter/forza/horizon6/:version/decode', methodNotAllowed('POST'));
  router.all('/openapi.json', methodNotAllowed('GET'));

  return router;
}

/**
 * Factory for a 405 handler advertising the allowed method(s) via `Allow`.
 * Accepts either a single method or a comma-joined list.
 */
function methodNotAllowed(allow: string) {
  return (_req: Request, res: Response) => {
    res.set('Allow', allow);
    res.status(405).json({
      error: 'method_not_allowed',
      message: `Only ${allow} is supported.`,
    });
  };
}

function openApiHandler(_req: Request, res: Response) {
  res.status(200).json(openApiSpec);
}

function encodeHandler(req: Request, res: Response, _next: NextFunction) {
  // Express 4's typings allow `string | string[]` for route params. Our route
  // pattern is a single-segment param, so it's always a string in practice —
  // coerce for the type checker.
  const version = String(req.params.version);
  if (!isKnownVersion(version)) {
    return res.status(404).json({
      error: 'unknown_version',
      message: `Unknown FH6 version "${version}".`,
      knownVersions: getKnownVersions(),
    });
  }

  const unitRaw = (req.query.unit as string | undefined) ?? (req.body && req.body.unit);
  const unit = parseUnit(unitRaw);
  if (unit === null) {
    return res.status(400).json({
      error: 'invalid_unit',
      message: 'Unit must be "metric" or "imperial".',
    });
  }

  const payload = extractPayload(req.body);

  try {
    const result = encodeFH6(payload, {
      version,
      unit,
      baseUrl: absoluteBaseUrl(req),
    });
    return res.status(200).json(result);
  } catch (err) {
    if (err instanceof ValidationError) {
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
}

function decodeHandler(req: Request, res: Response, _next: NextFunction) {
  const version = String(req.params.version);
  if (!isKnownVersion(version)) {
    return res.status(404).json({
      error: 'unknown_version',
      message: `Unknown FH6 version "${version}".`,
      knownVersions: getKnownVersions(),
    });
  }

  // Accept `{ encoded: "M:..." }` in the body. Empty string is legal and
  // returns the default form (mirrors SPA URL behavior).
  const encoded = req.body && typeof req.body === 'object' ? (req.body as { encoded?: unknown }).encoded : undefined;
  if (typeof encoded !== 'string') {
    return res.status(400).json({
      error: 'missing_encoded',
      message: 'Request body must include an "encoded" string field.',
    });
  }

  try {
    const result = decodeFH6(encoded, { version });
    return res.status(200).json(result);
  } catch (err) {
    if (err instanceof DecodeError) {
      return res.status(400).json({
        error: 'decode_failed',
        message: err.message,
      });
    }
    // eslint-disable-next-line no-console
    console.error('FH6 decode error:', err);
    return res.status(500).json({ error: 'internal_error', message: 'Failed to decode FH6 payload.' });
  }
}

function parseUnit(value: unknown): GlobalUnit | null {
  if (value === undefined || value === null || value === '') return 'Metric';
  const normalized = String(value).toLowerCase();
  if (normalized === 'imperial' || normalized === 'i') return 'Imperial';
  if (normalized === 'metric' || normalized === 'm') return 'Metric';
  return null;
}

function absoluteBaseUrl(req: Request): string {
  const proto = (req.headers['x-forwarded-proto'] as string | undefined) || req.protocol || 'http';
  const host = req.headers.host;
  return host ? `${proto}://${host}` : '';
}

/**
 * Callers may send either the raw `FH6Setup` at the root of the body or wrap
 * it in `{ tune: ... }` / `{ tuneSetup: ... }`. Detect and unwrap so the tool
 * can pick whichever shape is most convenient.
 */
function extractPayload(body: unknown): unknown {
  if (!body || typeof body !== 'object') return body;
  const obj = body as Record<string, unknown>;
  // Raw setup — has known top-level FH6Setup keys.
  if ('build' in obj && 'tune' in obj) return obj;
  if ('tuneSetup' in obj && typeof obj.tuneSetup === 'object') return obj.tuneSetup;
  if ('tune' in obj && typeof obj.tune === 'object' && !('build' in obj)) return obj.tune;
  return obj;
}
