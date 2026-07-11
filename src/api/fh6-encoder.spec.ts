import { describe, expect, it } from 'vitest';

import getFH6DefaultFormV1 from '../components/formatter/horizon6/FH6Setup';
import useFormEncoder from '../lib/useFormEncoder';

import { encodeFH6, ValidationError } from './fh6-encoder';

import type { FH6Setup } from '../components/formatter/horizon6/FH6Setup';

function stripPrefix(encoded: string): string {
  if (encoded.startsWith('M:') || encoded.startsWith('I:')) return encoded.slice(2);
  return encoded;
}

describe('encodeFH6', () => {
  it('round-trips a filled default form through the SPA decoder', () => {
    const filled = getFH6DefaultFormV1();
    filled.make = 'Ford';
    filled.model = 'GT';
    filled.stats.hp = '650';
    filled.tune.tires.front = '30';
    filled.tune.tires.rear = '32';
    filled.tune.gears.ratios = ['3.5', '2.4', '1.8', '1.3', '1.0', '0.85', '', '', '', '', ''];

    const result = encodeFH6(filled, { version: 'v1', unit: 'Metric', baseUrl: 'https://optn.club' });

    expect(result.version).toBe('v1');
    expect(result.encoded.startsWith('M:')).toBe(true);
    expect(result.url).toBe(`https://optn.club/formatter/forza/horizon6/v1/${result.encoded}`);

    const encoder = useFormEncoder<FH6Setup>(getFH6DefaultFormV1);
    const decoded = encoder.decode(stripPrefix(result.encoded));
    expect(decoded).toEqual(filled);
  });

  it('uses the imperial prefix when requested', () => {
    const filled = getFH6DefaultFormV1();
    filled.make = 'Mazda';
    const result = encodeFH6(filled, { unit: 'Imperial' });
    expect(result.encoded.startsWith('I:')).toBe(true);
  });

  it('returns an empty encoded segment for the default form', () => {
    // Matches SPA behavior: an unchanged form encodes to '' so the URL stays clean.
    const result = encodeFH6(getFH6DefaultFormV1(), { unit: 'Metric', baseUrl: 'https://optn.club' });
    expect(result.encoded).toBe('');
    expect(result.url).toBe('https://optn.club/formatter/forza/horizon6/v1/');
  });

  it('rejects unknown properties with a structured issue', () => {
    const bad = { ...getFH6DefaultFormV1(), somethingExtra: 'nope' };
    let caught: unknown;
    try {
      encodeFH6(bad);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ValidationError);
    const err = caught as ValidationError;
    expect(err.issues.some((i) => i.path === 'somethingExtra' && i.reason === 'unknown property')).toBe(true);
  });

  it('rejects type mismatches with a path pointing at the offending field', () => {
    const bad = getFH6DefaultFormV1() as unknown as Record<string, unknown>;
    (bad.stats as Record<string, unknown>).hp = 650; // should be string
    let caught: unknown;
    try {
      encodeFH6(bad);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ValidationError);
    const err = caught as ValidationError;
    expect(err.issues).toContainEqual({ path: 'stats.hp', reason: 'expected string' });
  });

  it('rejects unknown versions', () => {
    expect(() => encodeFH6(getFH6DefaultFormV1(), { version: 'v99' })).toThrow(ValidationError);
  });

  it('rejects missing required properties', () => {
    const bad = getFH6DefaultFormV1() as unknown as Record<string, unknown>;
    delete (bad.stats as Record<string, unknown>).hp;
    let caught: unknown;
    try {
      encodeFH6(bad);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ValidationError);
    const err = caught as ValidationError;
    expect(err.issues).toContainEqual({ path: 'stats.hp', reason: 'missing required property' });
  });
});
