import { compressToBase64 } from 'lz-string';
import { describe, expect, it } from 'vitest';

import getFH6DefaultFormV1 from '../components/formatter/horizon6/FH6Setup';
import useFormEncoder from '../lib/useFormEncoder';

import { DecodeError, decodeFH6, encodeFH6, ValidationError } from './fh6-encoder';

import type { FH6Setup } from '../components/formatter/horizon6/FH6Setup';

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

/** Strip the `M:` / `I:` prefix (and any percent-encoding) from an encoded segment. */
function stripPrefix(encoded: string): string {
  const decoded = encoded.includes('%') ? decodeURIComponent(encoded) : encoded;
  if (decoded.startsWith('M:') || decoded.startsWith('I:')) return decoded.slice(2);
  return decoded;
}

/**
 * Local mirror of `encodePathParam` from fh6-encoder.ts, used by the
 * vue-router drift test. Kept as a copy on purpose so any divergence between
 * the test's expectation and the production helper is caught explicitly.
 */
function mirrorEncodePathParam(s: string): string {
  return encodeURI(s).replace(/#/g, '%23').replace(/\?/g, '%3F').replace(/\//g, '%2F');
}

/** Invoke encodeFH6 and return the thrown ValidationError, or fail the test. */
function expectValidationError(fn: () => unknown): ValidationError {
  try {
    fn();
  } catch (err) {
    if (err instanceof ValidationError) return err;
    throw err;
  }
  throw new Error('Expected encodeFH6 to throw ValidationError, but it did not throw.');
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

  it('encodes the URL segment exactly like vue-router does for a path param', () => {
    const filled = getFH6DefaultFormV1();
    // Fill enough fields to guarantee the compressed output contains at least
    // one `/` character (which vue-router encodes as `%2F`) and, ideally,
    // characters that could distinguish encodeURI from encodeURIComponent
    // (letters, `+`, `=`, `:` from the `M:` prefix).
    filled.make = 'Bayerische Motoren Werke Aktiengesellschaft';
    filled.model = 'M340i xDrive Touring';
    filled.stats.hp = '387';
    filled.tune.gears.ratios = ['3.5', '2.4', '1.8', '1.3', '1.0', '0.85', '', '', '', '', ''];

    const { encoded } = encodeFH6(filled, { unit: 'Metric' });

    // The `M:` prefix's colon MUST remain unencoded (legal RFC 3986 pchar).
    expect(encoded.startsWith('M:')).toBe(true);
    // No stray unencoded `/` in the segment — vue-router encodes it to %2F.
    expect(encoded).not.toContain('/');
  });

  it("matches vue-router's own path-param encoding byte-for-byte (drift guard)", async () => {
    // vue-router does not export its encoding helpers publicly. This test
    // guards against silent divergence: it pushes a route through a real
    // Router instance using named-route `params` (which is what the SPA
    // does via `router.replace({ params: { encodedForm: ... } })`), reads
    // the resulting `fullPath`, and compares it against our local mirror
    // of vue-router's encodeParam.
    //
    // If vue-router ever changes how it encodes path params, this test will
    // go red and the maintainer should update `encodePathParam` in
    // fh6-encoder.ts to match.
    const { createMemoryHistory, createRouter } = await import('vue-router');

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ name: 'r', path: '/x/:seg', component: {} }],
    });

    // Shapes that exercise every character lz-string might emit, plus the
    // `M:` / `I:` prefixes and the two other characters vue-router encodes
    // (`#`, `?`) — even though lz-string base64 doesn't emit them, they're
    // included so a regression in either direction is caught.
    const cases = ['M:abc', 'M:abc+def/ghi=jkl', 'I:aB0+/=', 'M:only-letters-and-digits-1234', 'M:with#hash?question'];

    // Serial pushes to a single Router: use reduce so ESLint's
    // no-restricted-syntax (airbnb) doesn't flag a `for..of`.
    await cases.reduce(async (prev, raw) => {
      await prev;
      await router.push({ name: 'r', params: { seg: raw } });
      const routerEncoded = router.currentRoute.value.fullPath.replace('/x/', '');
      const ourEncoded = mirrorEncodePathParam(raw);
      expect(ourEncoded).toBe(routerEncoded);
    }, Promise.resolve());
  });

  describe('validation', () => {
    it('rejects unknown properties with a structured issue', () => {
      const bad = { ...getFH6DefaultFormV1(), somethingExtra: 'nope' };
      const err = expectValidationError(() => encodeFH6(bad));
      expect(err.issues).toContainEqual({ path: 'somethingExtra', reason: 'unknown property' });
    });

    it('rejects missing required properties', () => {
      const bad = getFH6DefaultFormV1() as unknown as Record<string, unknown>;
      delete (bad.stats as Record<string, unknown>).hp;
      const err = expectValidationError(() => encodeFH6(bad));
      expect(err.issues).toContainEqual({ path: 'stats.hp', reason: 'missing required property' });
    });

    it('rejects a real type mismatch (object where scalar is expected)', () => {
      const bad = getFH6DefaultFormV1() as unknown as Record<string, unknown>;
      (bad.stats as Record<string, unknown>).hp = { nested: true };
      const err = expectValidationError(() => encodeFH6(bad));
      expect(err.issues).toContainEqual({ path: 'stats.hp', reason: 'expected string' });
    });

    it('rejects a boolean where a string is expected (booleans stay strict)', () => {
      const bad = getFH6DefaultFormV1() as unknown as Record<string, unknown>;
      (bad.stats as Record<string, unknown>).hp = true;
      const err = expectValidationError(() => encodeFH6(bad));
      expect(err.issues).toContainEqual({ path: 'stats.hp', reason: 'expected string' });
    });

    it('rejects unknown versions', () => {
      expect(() => encodeFH6(getFH6DefaultFormV1(), { version: 'v99' })).toThrow(ValidationError);
    });

    describe('number ↔ string coercion (real-world tolerance)', () => {
      it('accepts a native number where a string is expected (coerced to string)', () => {
        const filled = getFH6DefaultFormV1() as unknown as Record<string, unknown>;
        (filled.stats as Record<string, unknown>).hp = 650;
        expect(() => encodeFH6(filled)).not.toThrow();
      });

      it('accepts native numbers inside a string[] (each element coerced)', () => {
        const filled = getFH6DefaultFormV1() as unknown as { tune: { gears: { ratios: unknown } } };
        filled.tune.gears.ratios = [3.5, 2.4, 1.8, 1.3, 1.0, 0.85, '', '', '', '', ''];
        expect(() => encodeFH6(filled as unknown as Parameters<typeof encodeFH6>[0])).not.toThrow();
      });
    });
  });

  describe('Regressions', () => {
    it('correctly encodes a real BMW M340i tune payload with mixed number/string values', () => {
      // Captured from a real tune-file reader that serializes numeric fields
      // as JSON numbers (tires: 2.7, camber: -1.5, arb: 65, diff.rear.accel: 80,
      // etc.) rather than the strings the SPA's <input> fields produce. The
      // encoder must accept both.
      const tune = JSON.parse(
        '{"make":"BMW","model":"M340i","tune":{"tires":{"front":2.7,"rear":2.7,"units":"bar"},"gears":{"ratios":["1","1","2","3","4","5","6","","","",""],"na":false},"camber":{"front":-1.5,"rear":-0.5},"toe":{"front":0,"rear":0},"caster":"7","arb":{"front":1,"rear":65,"na":false},"springs":{"front":100,"rear":100,"units":"kgf/mm","na":false},"rideHeight":{"front":10,"rear":10,"units":"cm","na":false},"damping":{"front":9,"rear":9,"na":false},"bump":{"front":5,"rear":5,"na":false},"aero":{"front":100,"rear":250,"units":"kgf","na":false},"brake":{"na":false,"bias":"54","pressure":"90"},"diff":{"front":{"accel":"","decel":""},"rear":{"accel":80,"decel":30},"center":"","na":false}},"build":{"conversions":{"engine":"B58","drivetrain":"RWD","aspiration":"Turbo","bodyKit":"Stock"},"engine":{"intake":"Race","intakeManifold":"Race","carburator":"Race","fuelSystem":"Race","ignition":"Race","exhaust":"Race","camshaft":"Race","valves":"Race","displacement":"Race","pistons":"Race","turbo":"Race","twinTurbo":"Race","supercharger":"Race","centrifugalSupercharger":"Race","intercooler":"Race","oilCooling":"Race","flywheel":"Race","motorAndBattery":"Race","restrictorPlate":"Remove Restrictor"},"platformAndHandling":{"brakes":"Race","springs":"Race","frontArb":"Race","rearArb":"Race","chassisReinforcement":"Race","weightReduction":"Race"},"drivetrain":{"clutch":"Race","transmission":"Race","driveline":"Race","differential":"Race"},"tiresAndRims":{"compound":"Rally","width":{"front":225,"rear":255},"rimStyle":{"front":{"type":"Sport","name":"Front Rim"},"rear":{"type":"Sport","name":"Rear Rims"}},"rimSize":{"front":19,"rear":19},"trackWidth":{"front":"Third","rear":"Third"},"profileSize":{"front":"Third","rear":"Third"}},"aeroAndAppearance":{"frontBumper":"Adro","rearBumper":"AC Schnitzer","rearWing":"M Performance","sideSkirts":"M Performance","hood":""}},"stats":{"pi":"700","classification":"A","hp":"392","torque":"550","weight":"1820","balance":"51","topSpeed":"","zeroToSixty":"4.2","zeroToHundred":"","shareCode":""}}',
      );

      expect(() => encodeFH6(tune, { version: 'v1' })).not.toThrow();
    });
  });
});

describe('decodeFH6', () => {
  it('round-trips: encode then decode returns the original tune', () => {
    const original = getFH6DefaultFormV1();
    original.make = 'Ford';
    original.model = 'GT';
    original.stats.hp = '650';

    const { encoded } = encodeFH6(original);
    const { tune, version, unit } = decodeFH6(encoded);

    expect(version).toBe('v1');
    expect(unit).toBe('Metric');
    expect(tune).toEqual(original);
  });

  it('reflects the Imperial prefix in the unit field', () => {
    const original = getFH6DefaultFormV1();
    original.make = 'Mazda';
    const { encoded } = encodeFH6(original, { unit: 'Imperial' });
    const { unit } = decodeFH6(encoded);
    expect(unit).toBe('Imperial');
  });

  it('returns the default form for an empty string', () => {
    const { tune, unit } = decodeFH6('');
    expect(unit).toBe('Metric');
    expect(tune).toEqual(getFH6DefaultFormV1());
  });

  it('treats a missing prefix as Metric (mirrors SPA URL behavior)', () => {
    const original = getFH6DefaultFormV1();
    original.make = 'BMW';
    const { encoded } = encodeFH6(original);
    const rawBase64 = encoded.slice(2); // strip "M:"
    const { unit, tune } = decodeFH6(rawBase64);
    expect(unit).toBe('Metric');
    expect(tune.make).toBe('BMW');
  });

  it('throws DecodeError when the encoded string decompresses to invalid JSON', () => {
    const garbage = compressToBase64('not-json-at-all');
    expect(() => decodeFH6(`M:${garbage}`)).toThrow(DecodeError);
  });

  it('throws DecodeError when the base64 fails to decompress (does NOT silently return defaults)', () => {
    // Random base64 chars that don't form a valid lz-string payload — the SPA
    // silently returns the default form; the API must not, so real bad input
    // surfaces to callers.
    expect(() => decodeFH6('M:!!!not-real-base64!!!')).toThrow(DecodeError);
  });

  it('throws DecodeError for a malformed percent-escape sequence', () => {
    expect(() => decodeFH6('M:%ZZ')).toThrow(DecodeError);
  });

  it('throws DecodeError for non-string input', () => {
    expect(() => decodeFH6(42 as unknown as string)).toThrow(DecodeError);
  });

  it('throws DecodeError for an unknown version', () => {
    expect(() => decodeFH6('', { version: 'v99' })).toThrow(DecodeError);
  });

  describe('Regressions', () => {
    it('correctly decodes a percent-encoded URL segment captured from the SPA', () => {
      // Captured from the SPA browser URL bar. vue-router percent-encodes the
      // lz-string base64 characters `+` / `/` / `=` as `%2B` / `%2F` / `%3D`
      // when writing to the URL, but leaves the `M:` prefix's colon intact.
      // Any regression that causes decode to silently fall back to the default
      // form (rather than throwing DecodeError or returning the real tune)
      // will fail this test loudly.
      const encoded =
        'M:NoIgggJgTg9iA0IHgMIAIDKBjAFgOwEsAXALwFMpkBZNABQoDMYoBbAQzyzOrsefc7dEAFQCuUAEZxEAZ2QAlAOoARZACEArAA5klRHpAGjuk%2FtOHzxs9Ys2jV244fPLutsgDMUCJ+8IAjACc8EGIAGKweERo8gQsyDIADgpkbFAxcXKyyYhePrl+8ABMRRrFGmUgalSK1B4ALAAMBMga%2FshgnoFFyADsjY3IQ4gVg4j+WkVjSIj1AHQ9IQOIDAiljYgA1gDmqyErCABslRr1yHsggWOVe2UAtP5z941PiL0IwSB7n8MzXwhaDYeDb%2FeCgdrjZCLEAeZBnEbIQ6%2FZEAXSWB3RICw8SWIL2%2FmWIB2DAA9CwcUU5r1ilTEBI0ggNo0UUA=';

      const { tune, unit } = decodeFH6(encoded);
      expect(unit).toBe('Metric');
      expect(tune.make).toBe('BMW');
      expect(tune.model).toBe('M340i');
    });

    it('round-trips through the full URL layer: encode → paste-into-URL → decode', () => {
      // What a real user does: encode a tune, take the resulting URL segment,
      // and hand it back to the decode endpoint. This exercises the exact
      // same characters vue-router produces in the SPA URL bar.
      const original = getFH6DefaultFormV1();
      original.make = 'BMW';
      original.model = 'M340i';
      original.stats.hp = '387';

      const { encoded } = encodeFH6(original, { unit: 'Imperial' });
      // Simulate the segment travelling through the URL layer: no additional
      // transformation, because encodeFH6 already emits percent-encoded chars.
      const { tune, unit } = decodeFH6(encoded);
      expect(unit).toBe('Imperial');
      expect(tune).toEqual(original);
    });
  });
});
