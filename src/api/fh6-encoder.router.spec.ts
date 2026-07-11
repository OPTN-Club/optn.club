import express from 'express';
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
});
