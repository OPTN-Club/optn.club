/**
 * Server-side entry point for encoding FH6 tune payloads into the mangled,
 * lz-string base64 URL segment used by the FH6 formatter.
 *
 * This module is bundled to CommonJS (see `vite.api.config.ts`) and
 * consumed by `server.js` at runtime. It intentionally has NO Vue / router
 * imports so it can run in plain Node.
 *
 * Source of truth for the encoding pipeline and default form shape is shared
 * with the SPA (`src/lib/useFormEncoder.ts` and `src/components/formatter/
 * horizon6/FH6Setup.ts`), so browser and server always agree.
 */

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
  const encoded = encodedBase64 ? `${prefix}${encodedBase64}` : '';

  const path = `/formatter/forza/horizon6/${version}/${encoded}`;
  const url = options.baseUrl ? `${trimTrailingSlash(options.baseUrl)}${path}` : path;

  return { encoded, url, version };
}

function trimTrailingSlash(s: string): string {
  return s.endsWith('/') ? s.slice(0, -1) : s;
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
      // Element-type check: use the first template element's typeof when available.
      const expectedElementType = templateValue.length > 0 ? typeName(templateValue[0]) : null;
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

    // Primitive: string | number | boolean. Be strict about the shape.
    const expectedType = typeName(templateValue);
    if (typeName(payloadValue) !== expectedType) {
      issues.push({ path: nextPath, reason: `expected ${expectedType}` });
      result[key] = templateValue;
      return;
    }
    result[key] = payloadValue;
  });

  return result;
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
