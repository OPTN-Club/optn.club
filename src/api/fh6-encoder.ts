/**
 * Server-side entry point for encoding and decoding FH6 tune payloads to and
 * from the mangled, lz-string base64 URL segment used by the FH6 formatter.
 *
 * This module is bundled to CommonJS (see `vite.api.config.ts`) and
 * consumed by `server.js` at runtime. It intentionally has NO Vue / router
 * imports so it can run in plain Node.
 *
 * Source of truth for the encoding pipeline and default form shape is shared
 * with the SPA (`src/lib/useFormEncoder.ts` and `src/components/formatter/
 * horizon6/FH6Setup.ts`), so browser and server always agree.
 */

/* eslint-disable max-classes-per-file --
   This module cohesively defines both encode and decode, each with a distinct
   error class (ValidationError and DecodeError). Splitting them across files
   would fragment the API surface for no readability gain. */

import { decompressFromBase64 } from 'lz-string';

import { getFH6DefaultForm } from '../components/formatter/horizon6/FH6Setup';
import useFormEncoder from '../lib/useFormEncoder';

import type { FH6Setup } from '../components/formatter/horizon6/FH6Setup';
import type { GlobalUnit } from '../lib/types';

// Re-exported so callers of the CJS bundle (e.g. tests, ops tooling) can build
// a well-shaped default payload without importing SPA source directly.
export { getFH6DefaultForm };

const UNIT_PREFIX_METRIC = 'M:';
const UNIT_PREFIX_IMPERIAL = 'I:';

const KNOWN_VERSIONS = ['v1'] as const;
export type FH6Version = typeof KNOWN_VERSIONS[number];

export interface EncodeOptions {
  /** FH6 formatter version. Defaults to the latest known version. */
  version?: string;
  /** Unit prefix applied to the encoded segment. Defaults to `Metric`. */
  unit?: GlobalUnit;
  /**
   * Base URL used to build the canonical `url` field in the response.
   * Example: `https://optn.club`. When omitted, only `encoded` and `version`
   * are meaningful; `url` will be a path-only string.
   */
  baseUrl?: string;
}

export interface EncodeResult {
  /** The URL segment: `M:<base64>` or `I:<base64>`. */
  encoded: string;
  /** Full URL when `baseUrl` is provided, otherwise the path only. */
  url: string;
  /** The FH6 version used to encode. */
  version: FH6Version;
}

export interface ValidationIssue {
  path: string;
  reason: string;
}

export class ValidationError extends Error {
  readonly issues: ValidationIssue[];

  constructor(issues: ValidationIssue[]) {
    super(`FH6 payload validation failed: ${issues.length} issue(s)`);
    this.name = 'ValidationError';
    this.issues = issues;
  }
}

export function isKnownVersion(version: string): version is FH6Version {
  return (KNOWN_VERSIONS as readonly string[]).includes(version);
}

export function getKnownVersions(): readonly FH6Version[] {
  return KNOWN_VERSIONS;
}

/**
 * Encode an FH6Setup payload into the mangled base64 URL segment.
 *
 * Throws `ValidationError` when the payload doesn't match the FH6 default
 * form's shape (missing keys, unknown keys, or type mismatches).
 */
export function encodeFH6(payload: unknown, options: EncodeOptions = {}): EncodeResult {
  const version = options.version ?? 'v1';
  if (!isKnownVersion(version)) {
    throw new ValidationError([{ path: 'version', reason: `Unknown FH6 version "${version}"` }]);
  }

  const defaultForm = getFH6DefaultForm(version);
  const issues: ValidationIssue[] = [];
  const validated = validateAndMerge(payload, defaultForm as unknown as Record<string, unknown>, '', issues);
  if (issues.length > 0) {
    throw new ValidationError(issues);
  }

  const encoder = useFormEncoder<FH6Setup>(() => getFH6DefaultForm(version));
  const encodedBase64 = encoder.encode(validated as unknown as FH6Setup);

  const prefix = options.unit === 'Imperial' ? UNIT_PREFIX_IMPERIAL : UNIT_PREFIX_METRIC;
  const rawSegment = encodedBase64 ? `${prefix}${encodedBase64}` : '';

  // Encode exactly the way vue-router encodes a path parameter (see
  // `encodeParam` in vue-router's source): `encodeURI` first (which leaves
  // `+`, `=`, `:` intact — they are all legal in an RFC 3986 pchar), then
  // additionally percent-encode `/` (→ `%2F`), `#` (→ `%23`), and `?`
  // (→ `%3F`) because those would otherwise be interpreted as path
  // separators / fragment / query markers. This produces byte-for-byte the
  // same string vue-router emits in the SPA URL bar.
  const encoded = encodePathParam(rawSegment);

  const path = `/formatter/forza/horizon6/${version}/${encoded}`;
  const url = options.baseUrl ? `${trimTrailingSlash(options.baseUrl)}${path}` : path;

  return { encoded, url, version };
}

function trimTrailingSlash(s: string): string {
  return s.endsWith('/') ? s.slice(0, -1) : s;
}

/**
 * Mirror vue-router's `encodeParam` for path parameters.
 *
 * Chain: `encodeURI(...)` (safe for RFC 3986 reserved+unreserved) then
 * additionally percent-encode `/`, `#`, `?` because those would be
 * interpreted as URL path/fragment/query separators inside a single segment.
 * The `#` and `?` replacements happen inside the intermediate result before
 * the `/` replacement so we don't double-encode `%2F`.
 *
 * lz-string base64 emits `A-Z a-z 0-9 + / =`; of those only `/` is touched
 * by this pipeline, matching vue-router exactly.
 */
function encodePathParam(s: string): string {
  return encodeURI(s)
    .replace(/#/g, '%23')
    .replace(/\?/g, '%3F')
    .replace(/\//g, '%2F');
}

// ---------------------------------------------------------------------------
// Decode
// ---------------------------------------------------------------------------

export interface DecodeOptions {
  /** FH6 formatter version. Defaults to the latest known version. */
  version?: string;
}

export interface DecodeResult {
  /** The reconstructed FH6 tune setup. */
  tune: FH6Setup;
  /** The FH6 version used to decode. */
  version: FH6Version;
  /**
   * Unit inferred from the encoded segment's prefix:
   * - `M:` → `Metric`
   * - `I:` → `Imperial`
   * - no prefix → `Metric` (mirrors the SPA's default when a URL omits the prefix)
   */
  unit: GlobalUnit;
}

/**
 * Thrown when the encoded segment can't be turned back into a tune. Details
 * (malformed base64 / decompress failure / JSON parse failure) are logged
 * server-side but not exposed in the error message.
 */
export class DecodeError extends Error {
  constructor(message = 'The encoded string could not be decoded.') {
    super(message);
    this.name = 'DecodeError';
  }
}

/**
 * Decode a mangled base64 URL segment (with or without the `M:` / `I:` unit
 * prefix) back into an `FH6Setup` object.
 *
 * The input may be:
 * - A raw base64 segment (e.g. `M:N4Ig...` with `+`/`/`/`=` intact).
 * - A percent-encoded URL path segment (e.g. `M:N4Ig...%2FAJk%3D`), as
 *   produced by `encodeFH6` and by vue-router in the SPA URL bar. This is
 *   what users typically paste when copying URLs from the browser.
 *
 * Mirrors the SPA's behavior:
 * - Empty input → the FH6 default form, `unit: 'Metric'`.
 * - Prefix `M:` / `I:` → stripped and reflected in `unit`.
 * - Missing prefix → treated as `Metric` (same as the SPA when reading a
 *   pre-prefix URL).
 *
 * Throws `DecodeError` on any decoding failure. Unlike the SPA's silent
 * fallback to the default form on garbage input, the API surfaces failures
 * loudly so callers can distinguish "no tune" from "your input was broken".
 */
export function decodeFH6(encoded: unknown, options: DecodeOptions = {}): DecodeResult {
  const version = options.version ?? 'v1';
  if (!isKnownVersion(version)) {
    throw new DecodeError(`Unknown FH6 version "${version}".`);
  }

  if (typeof encoded !== 'string') {
    throw new DecodeError('Encoded value must be a string.');
  }

  const decodedUri = uriDecodeTolerant(encoded);
  const { unit, stripped } = stripUnitPrefix(decodedUri);

  // Empty input is legal and yields the default form (mirrors the SPA).
  if (stripped === '') {
    const tune = getFH6DefaultForm(version);
    return { tune, version, unit };
  }

  // Explicitly check the low-level decompress step. `useFormEncoder.decode`
  // swallows a `null` result from `decompressFromBase64` and silently returns
  // the default form — that is fine for the SPA's URL-reading UX but hides
  // real garbage input from an API caller. Detecting it here lets us throw
  // a proper `DecodeError` and surface the failure.
  const decompressed = decompressFromBase64(stripped);
  if (decompressed === null || decompressed === '') {
    throw new DecodeError();
  }

  const decoder = useFormEncoder<FH6Setup>(() => getFH6DefaultForm(version));

  try {
    const tune = decoder.decode(stripped, false);
    return { tune, version, unit };
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('FH6 decode error:', err);
    throw new DecodeError();
  }
}

/**
 * Apply `decodeURIComponent` safely. Malformed `%XX` sequences make
 * `decodeURIComponent` throw `URIError` — we translate that into a proper
 * `DecodeError`. Inputs with no `%` characters (raw base64) pass through
 * unchanged.
 */
function uriDecodeTolerant(s: string): string {
  if (!s.includes('%')) return s;
  try {
    return decodeURIComponent(s);
  } catch {
    throw new DecodeError('Encoded value contains a malformed percent-escape sequence.');
  }
}

function stripUnitPrefix(encoded: string): { unit: GlobalUnit; stripped: string } {
  if (encoded.startsWith(UNIT_PREFIX_METRIC)) {
    return { unit: 'Metric', stripped: encoded.slice(UNIT_PREFIX_METRIC.length) };
  }
  if (encoded.startsWith(UNIT_PREFIX_IMPERIAL)) {
    return { unit: 'Imperial', stripped: encoded.slice(UNIT_PREFIX_IMPERIAL.length) };
  }
  // No prefix: treat as Metric (matches SPA behavior for pre-prefix URLs).
  return { unit: 'Metric', stripped: encoded };
}

/**
 * Recursively validate the payload against the shape of the default form.
 *
 * - Missing keys, unknown keys, and type mismatches produce structured issues.
 * - When there are no issues, returns a new object with only the keys from the
 *   default form, filled from the payload. This guarantees the encoder sees a
 *   well-formed object even if the caller sent extra properties.
 */
function validateAndMerge(
  payload: unknown,
  template: Record<string, unknown>,
  path: string,
  issues: ValidationIssue[],
): Record<string, unknown> {
  if (!isPlainObject(payload)) {
    issues.push({ path: path || '<root>', reason: 'expected object' });
    return { ...template };
  }

  const templateKeys = new Set(Object.keys(template));
  const payloadKeys = new Set(Object.keys(payload));

  // Unknown-key check
  payloadKeys.forEach((key) => {
    if (!templateKeys.has(key)) {
      issues.push({ path: joinPath(path, key), reason: 'unknown property' });
    }
  });

  const result: Record<string, unknown> = {};

  templateKeys.forEach((key) => {
    const nextPath = joinPath(path, key);
    const templateValue = template[key];
    const hasKey = Object.prototype.hasOwnProperty.call(payload, key);

    if (!hasKey) {
      issues.push({ path: nextPath, reason: 'missing required property' });
      result[key] = templateValue;
      return;
    }

    const payloadValue = (payload as Record<string, unknown>)[key];

    if (Array.isArray(templateValue)) {
      if (!Array.isArray(payloadValue)) {
        issues.push({ path: nextPath, reason: 'expected array' });
        result[key] = templateValue;
        return;
      }
      // Element-type check: use the first template element's type when
      // available, applying the same string/number leniency as scalars.
      const expectedElementType = templateValue.length > 0 ? typeName(templateValue[0]) : null;
      if (expectedElementType === 'string' || expectedElementType === 'number') {
        result[key] = payloadValue.map((el, i) => {
          const coerced = coerceScalar(el, expectedElementType);
          if (coerced === null) {
            issues.push({ path: `${nextPath}[${i}]`, reason: `expected ${expectedElementType}` });
            return el;
          }
          return coerced;
        });
        return;
      }
      // Non-string/number element types (e.g. boolean) stay strict.
      if (expectedElementType) {
        payloadValue.forEach((el, i) => {
          if (typeName(el) !== expectedElementType) {
            issues.push({ path: `${nextPath}[${i}]`, reason: `expected ${expectedElementType}` });
          }
        });
      }
      result[key] = payloadValue;
      return;
    }

    if (isPlainObject(templateValue)) {
      result[key] = validateAndMerge(
        payloadValue,
        templateValue as Record<string, unknown>,
        nextPath,
        issues,
      );
      return;
    }

    // Primitive: string | number | boolean.
    // Strings and numbers are interchangeable — many form fields are typed
    // as `string` in the default form (because they come from <input> fields)
    // but real-world callers (game-file readers, JSON tune libraries) send
    // native numbers, and vice-versa. Coerce silently. Booleans stay strict.
    const expectedType = typeName(templateValue);
    if (expectedType === 'string' || expectedType === 'number') {
      const coerced = coerceScalar(payloadValue, expectedType);
      if (coerced === null) {
        issues.push({ path: nextPath, reason: `expected ${expectedType}` });
        result[key] = templateValue;
        return;
      }
      result[key] = coerced;
      return;
    }
    if (typeName(payloadValue) !== expectedType) {
      issues.push({ path: nextPath, reason: `expected ${expectedType}` });
      result[key] = templateValue;
      return;
    }
    result[key] = payloadValue;
  });

  return result;
}

/**
 * Coerce a scalar payload value to the requested primitive type, allowing
 * string ↔ number interchange. Returns `null` when coercion is not possible
 * (wrong shape entirely, or a string that isn't a valid number when the
 * template expects a number).
 *
 * Booleans and objects/arrays are never coerced — those still fail typing.
 * Empty strings coerce to empty strings when the template expects a string;
 * they do NOT coerce to 0 when the template expects a number (that would
 * mask real "missing value" errors).
 */
function coerceScalar(value: unknown, expected: 'string' | 'number'): string | number | null {
  const actual = typeName(value);
  if (actual === expected) return value as string | number;
  if (expected === 'string' && actual === 'number') return String(value);
  if (expected === 'number' && actual === 'string') {
    const trimmed = (value as string).trim();
    if (trimmed === '') return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function typeName(v: unknown): string {
  return typeof v;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function joinPath(prefix: string, key: string): string {
  return prefix ? `${prefix}.${key}` : key;
}
