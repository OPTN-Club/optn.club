import express from 'express';
import { compressToBase64 } from 'lz-string';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import getFH6DefaultFormV1 from '../components/formatter/horizon6/FH6Setup';

import { createFh6Router } from './fh6-encoder.router';

function buildApp() {
  const app = express();
  app.use('/api', createFh6Router());
  return app;
}

const ENCODE_PATH = '/api/formatter/forza/horizon6/v1/encode';
const DECODE_PATH = '/api/formatter/forza/horizon6/v1/decode';

describe('createFh6Router', () => {
  it('returns 200 with a Metric-prefixed URL for a valid payload', async () => {
    const filled = getFH6DefaultFormV1();
    filled.make = 'Ford';
    filled.model = 'GT';

    const res = await request(buildApp())
      .post(ENCODE_PATH)
      .send(filled)
      .set('accept', 'application/json');

    expect(res.status).toBe(200);
    expect(res.body.version).toBe('v1');
    expect(res.body.encoded.startsWith('M:')).toBe(true);
    expect(res.body.url).toMatch(/\/formatter\/forza\/horizon6\/v1\/M:/);
  });

  it('honours ?unit=imperial by emitting the I: prefix', async () => {
    const filled = getFH6DefaultFormV1();
    filled.make = 'Mazda';

    const res = await request(buildApp())
      .post(`${ENCODE_PATH}?unit=imperial`)
      .send(filled);

    expect(res.status).toBe(200);
    expect(res.body.encoded.startsWith('I:')).toBe(true);
  });

  it('returns 400 with structured issues for validation failures', async () => {
    const res = await request(buildApp())
      .post(ENCODE_PATH)
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('validation_failed');
    expect(Array.isArray(res.body.issues)).toBe(true);
    expect(res.body.issues.length).toBeGreaterThan(0);
    expect(res.body.issues[0]).toHaveProperty('path');
    expect(res.body.issues[0]).toHaveProperty('reason');
  });

  it('returns 400 for an invalid unit', async () => {
    const filled = getFH6DefaultFormV1();
    const res = await request(buildApp())
      .post(`${ENCODE_PATH}?unit=celsius`)
      .send(filled);

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('invalid_unit');
  });

  it('returns 404 for an unknown FH6 version', async () => {
    const res = await request(buildApp())
      .post('/api/formatter/forza/horizon6/v99/encode')
      .send({});

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('unknown_version');
    expect(res.body.knownVersions).toEqual(['v1']);
  });

  it('returns 405 with Allow: POST for non-POST methods', async () => {
    const res = await request(buildApp()).get(ENCODE_PATH);
    expect(res.status).toBe(405);
    expect(res.headers.allow).toBe('POST');
    expect(res.body.error).toBe('method_not_allowed');
  });

  describe('decode', () => {
    it('round-trips: encode then decode returns the original tune', async () => {
      const original = getFH6DefaultFormV1();
      original.make = 'Ford';
      original.model = 'GT';
      original.stats.hp = '650';

      const encodeRes = await request(buildApp()).post(ENCODE_PATH).send(original);
      expect(encodeRes.status).toBe(200);

      const decodeRes = await request(buildApp())
        .post(DECODE_PATH)
        .send({ encoded: encodeRes.body.encoded });
      expect(decodeRes.status).toBe(200);
      expect(decodeRes.body.version).toBe('v1');
      expect(decodeRes.body.unit).toBe('Metric');
      expect(decodeRes.body.tune).toEqual(original);
    });

    it('reflects the Imperial prefix in the unit field', async () => {
      const filled = getFH6DefaultFormV1();
      filled.make = 'Mazda';
      const encodeRes = await request(buildApp())
        .post(`${ENCODE_PATH}?unit=imperial`)
        .send(filled);

      const decodeRes = await request(buildApp())
        .post(DECODE_PATH)
        .send({ encoded: encodeRes.body.encoded });
      expect(decodeRes.status).toBe(200);
      expect(decodeRes.body.unit).toBe('Imperial');
    });

    it('returns the default form for an empty encoded string', async () => {
      const res = await request(buildApp())
        .post(DECODE_PATH)
        .send({ encoded: '' });
      expect(res.status).toBe(200);
      expect(res.body.unit).toBe('Metric');
      expect(res.body.tune).toEqual(getFH6DefaultFormV1());
    });

    it('treats a missing prefix as Metric', async () => {
      const filled = getFH6DefaultFormV1();
      filled.make = 'BMW';
      const encodeRes = await request(buildApp()).post(ENCODE_PATH).send(filled);
      // Strip the M: prefix and re-submit — mirrors SPA URL behavior.
      const rawBase64 = encodeRes.body.encoded.slice(2);

      const decodeRes = await request(buildApp())
        .post(DECODE_PATH)
        .send({ encoded: rawBase64 });
      expect(decodeRes.status).toBe(200);
      expect(decodeRes.body.unit).toBe('Metric');
      expect(decodeRes.body.tune.make).toBe('BMW');
    });

    it('returns 400 decode_failed when the encoded string decompresses to invalid JSON', async () => {
      // Valid lz-string base64 whose decompressed payload is NOT valid JSON.
      const garbage = compressToBase64('not-json-at-all');
      const res = await request(buildApp())
        .post(DECODE_PATH)
        .send({ encoded: `M:${garbage}` });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('decode_failed');
    });

    it('returns 400 decode_failed on random junk that fails to decompress', async () => {
      const res = await request(buildApp())
        .post(DECODE_PATH)
        .send({ encoded: 'M:!!!not-real-base64!!!' });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('decode_failed');
    });

    it('round-trips a payload through the encode endpoint (segment shape agnostic)', async () => {
      // Not every base64 output happens to contain `/` (the only char our
      // vue-router-compatible encoder percent-escapes), so we simply verify
      // the round-trip works regardless of whether the segment carries any
      // %XX sequences. The `uriDecodeTolerant` code path is covered directly
      // by the "raw + / =" and "captured SPA URL" cases below.
      const original = getFH6DefaultFormV1();
      original.make = 'Bayerische Motoren Werke Aktiengesellschaft';
      original.model = 'M340i xDrive Touring';
      original.stats.hp = '387';

      const encodeRes = await request(buildApp()).post(ENCODE_PATH).send(original);
      expect(encodeRes.status).toBe(200);

      const decodeRes = await request(buildApp())
        .post(DECODE_PATH)
        .send({ encoded: encodeRes.body.encoded });
      expect(decodeRes.status).toBe(200);
      expect(decodeRes.body.tune).toEqual(original);
    });

    it('accepts a hand-crafted percent-encoded segment (uriDecodeTolerant path)', async () => {
      // Produce a real encoded segment via the encode endpoint, then
      // aggressively percent-encode every character after the `M:` prefix.
      // This guarantees the decoder must run uriDecodeTolerant regardless of
      // which base64 characters lz-string happened to emit for this payload.
      const original = getFH6DefaultFormV1();
      original.make = 'BMW';
      const encodeRes = await request(buildApp()).post(ENCODE_PATH).send(original);
      const raw = decodeURIComponent(encodeRes.body.encoded); // "M:...clean base64..."
      const [prefix, ...rest] = [raw.slice(0, 2), raw.slice(2)];

      const heavilyEncoded = prefix + Array.from(rest.join('')).map((c) => {
        // encodeURIComponent for a single char handles both ASCII and Unicode
        // sanely; only skip chars encodeURIComponent leaves unchanged so we
        // force at least one %XX into the string.
        const enc = encodeURIComponent(c);
        return enc === c ? `%${c.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase()}` : enc;
      }).join('');
      expect(heavilyEncoded).toMatch(/%[0-9A-F]{2}/i);

      const decodeRes = await request(buildApp())
        .post(DECODE_PATH)
        .send({ encoded: heavilyEncoded });
      expect(decodeRes.status).toBe(200);
      expect(decodeRes.body.tune.make).toBe('BMW');
    });

    it('returns 400 missing_encoded when the body has no encoded field', async () => {
      const res = await request(buildApp()).post(DECODE_PATH).send({});
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('missing_encoded');
    });

    it('returns 404 for an unknown FH6 version', async () => {
      const res = await request(buildApp())
        .post('/api/formatter/forza/horizon6/v99/decode')
        .send({ encoded: '' });
      expect(res.status).toBe(404);
      expect(res.body.error).toBe('unknown_version');
    });

    it('returns 405 with Allow: POST for non-POST methods on /decode', async () => {
      const res = await request(buildApp()).get(DECODE_PATH);
      expect(res.status).toBe(405);
      expect(res.headers.allow).toBe('POST');
    });
  });

  describe('openapi.json', () => {
    const OPENAPI_PATH = '/api/openapi.json';

    it('returns a valid OpenAPI 3.1 document listing both endpoints', async () => {
      const res = await request(buildApp()).get(OPENAPI_PATH);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/^application\/json/);
      expect(res.body.openapi).toBe('3.1.0');
      expect(res.body.info).toBeDefined();
      expect(res.body.info.title).toBe('OPTN.club API');
      const paths = Object.keys(res.body.paths ?? {});
      expect(paths).toContain('/formatter/forza/horizon6/{version}/encode');
      expect(paths).toContain('/formatter/forza/horizon6/{version}/decode');
      expect(paths).toContain('/openapi.json');
      expect(res.body.components?.schemas).toHaveProperty('FH6Setup');
      expect(res.body.components?.schemas).toHaveProperty('EncodeResult');
      expect(res.body.components?.schemas).toHaveProperty('DecodeResult');
    });

    it('returns 405 with Allow: GET for non-GET methods on /openapi.json', async () => {
      const res = await request(buildApp()).post(OPENAPI_PATH).send({});
      expect(res.status).toBe(405);
      expect(res.headers.allow).toBe('GET');
      expect(res.body.error).toBe('method_not_allowed');
    });
  });
});
