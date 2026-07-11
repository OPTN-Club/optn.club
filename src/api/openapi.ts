/* eslint-disable camelcase --
   `OpenAPIV3_1` is the exported type name from the `openapi-types` package
   (matches the OpenAPI spec version "3.1"). We can't rename it. */

/* eslint-disable import/prefer-default-export --
   Named export mirrors the router file style and lets us add more named
   exports later (server URL builders, version helpers, etc.). */

/**
 * Hand-authored OpenAPI 3.1 document for the OPTN.club HTTP API.
 *
 * Kept as a typed TypeScript module (not YAML/JSON) so that:
 * - `openapi-types` catches shape mistakes at compile time.
 * - The spec is a plain import — no build-time file read, no parser dep.
 * - It bundles cleanly into `docs/api/fh6-encoder.cjs` alongside the router.
 *
 * MAINTENANCE:
 * - When you add / remove / change a route, update `paths` below and add a
 *   matching entry to the router in `fh6-encoder.router.ts`.
 * - When the FH6Setup TS type changes shape substantially, revisit the
 *   FH6Setup schema note. The schema deliberately documents only the
 *   top-level shape; the encode endpoint's strict validator is the
 *   authoritative check.
 */

import { getKnownVersions } from './fh6-encoder';

import type { OpenAPIV3_1 } from 'openapi-types';

const errorResponseSchema: OpenAPIV3_1.SchemaObject = {
  type: 'object',
  required: ['error', 'message'],
  properties: {
    error: { type: 'string', description: 'Machine-readable error code.' },
    message: { type: 'string', description: 'Human-readable explanation.' },
  },
};

const validationIssueSchema: OpenAPIV3_1.SchemaObject = {
  type: 'object',
  required: ['path', 'reason'],
  properties: {
    path: {
      type: 'string',
      description: 'Dot-delimited path into the payload, e.g. `stats.hp`.',
      example: 'stats.hp',
    },
    reason: {
      type: 'string',
      description: 'What was wrong at that path.',
      example: 'expected string',
    },
  },
};

const validationErrorResponseSchema: OpenAPIV3_1.SchemaObject = {
  type: 'object',
  required: ['error', 'message', 'issues'],
  properties: {
    error: { type: 'string', enum: ['validation_failed'] },
    message: { type: 'string' },
    issues: {
      type: 'array',
      items: { $ref: '#/components/schemas/ValidationIssue' },
    },
  },
};

const fh6SetupSchema: OpenAPIV3_1.SchemaObject = {
  type: 'object',
  description:
    'The full FH6 tune setup. Documented here at the top level only — the full ' +
    'nested shape (~150 leaf fields) is defined by the `FH6Setup` TypeScript ' +
    'type in `src/components/formatter/horizon6/FH6Setup.ts`. The encode ' +
    'endpoint validates the payload strictly against that shape and returns ' +
    'a structured `validation_failed` error listing any mismatches.',
  required: ['make', 'model', 'stats', 'build', 'tune', 'conversions', 'rimStyle'],
  properties: {
    make: { type: 'string', description: 'Car manufacturer.' },
    model: { type: 'string', description: 'Car model name.' },
    stats: { type: 'object', description: 'Displayed car stats (hp, weight, PI, etc.).' },
    build: { type: 'object', description: 'Upgrade categories (engine, drivetrain, tires and rims, etc.).' },
    tune: { type: 'object', description: 'Tune settings (tires, gears, alignment, springs, etc.).' },
    conversions: { type: 'object', description: 'Conversion selections (engine swap, drivetrain, aspiration, body kit).' },
    rimStyle: {
      type: 'object',
      description: 'Per-axle rim style: `{ front: { type, name }, rear: { type, name } }`.',
    },
  },
  additionalProperties: false,
};

const encodeResultSchema: OpenAPIV3_1.SchemaObject = {
  type: 'object',
  required: ['encoded', 'url', 'version'],
  properties: {
    encoded: {
      type: 'string',
      description:
        'The URL segment. Prefixed with `M:` for Metric or `I:` for Imperial. ' +
        'Base64 characters `+` / `/` / `=` are percent-encoded ' +
        '(`%2B` / `%2F` / `%3D`) so the segment is safe to paste directly ' +
        'into a browser address bar and matches exactly what vue-router ' +
        'produces in the SPA URL bar. Empty string when the payload ' +
        'matches the default form.',
      example: 'M:N4Ig...%2F...%3D',
    },
    url: {
      type: 'string',
      description: 'Full canonical URL when `baseUrl` is available; otherwise a path.',
      example: 'https://optn.club/formatter/forza/horizon6/v1/M:N4Ig...%2F...%3D',
    },
    version: {
      type: 'string',
      enum: getKnownVersions() as unknown as string[],
      description: 'FH6 formatter version used to encode.',
    },
  },
};

const decodeResultSchema: OpenAPIV3_1.SchemaObject = {
  type: 'object',
  required: ['tune', 'version', 'unit'],
  properties: {
    tune: { $ref: '#/components/schemas/FH6Setup' },
    version: {
      type: 'string',
      enum: getKnownVersions() as unknown as string[],
    },
    unit: {
      type: 'string',
      enum: ['Metric', 'Imperial'],
      description:
        'Unit inferred from the encoded segment prefix. `M:` → Metric, `I:` → Imperial, ' +
        'no prefix → Metric (mirrors SPA URL behavior).',
    },
  },
};

const versionParameter: OpenAPIV3_1.ParameterObject = {
  name: 'version',
  in: 'path',
  required: true,
  description: 'FH6 formatter version.',
  schema: {
    type: 'string',
    enum: getKnownVersions() as unknown as string[],
  },
};

export const openApiSpec: OpenAPIV3_1.Document = {
  openapi: '3.1.0',
  info: {
    title: 'OPTN.club API',
    version: '1.0.0',
    description:
      'HTTP API for the OPTN.club Forza tune formatter. Enables external tools ' +
      '(for example, tools that read tunes directly from the game files) to ' +
      'convert Forza Horizon 6 tune data to and from the shareable, mangled ' +
      'base64 URL segment used by the FH6 formatter web UI.',
    license: {
      name: 'See the project repository for license terms.',
    },
  },
  servers: [
    { url: 'https://optn.club/api', description: 'Production' },
    { url: 'http://localhost:8080/api', description: 'Local development' },
  ],
  tags: [
    { name: 'FH6', description: 'Forza Horizon 6 encode / decode.' },
    { name: 'Meta', description: 'Machine-readable API metadata.' },
  ],
  paths: {
    '/formatter/forza/horizon6/{version}/encode': {
      post: {
        tags: ['FH6'],
        summary: 'Encode an FH6 tune payload into a shareable URL segment.',
        description:
          'Accepts an `FH6Setup` JSON payload and returns the mangled, ' +
          'lz-string base64 URL segment used by the FH6 formatter. Reuses the ' +
          'exact same encoding pipeline as the SPA, so the result opens ' +
          'directly in the web UI.',
        parameters: [
          versionParameter,
          {
            name: 'unit',
            in: 'query',
            required: false,
            description: 'Unit prefix embedded in the encoded segment. Defaults to `metric`.',
            schema: { type: 'string', enum: ['metric', 'imperial'] },
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/FH6Setup' },
            },
          },
        },
        responses: {
          200: {
            description: 'Successfully encoded.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/EncodeResult' },
              },
            },
          },
          400: {
            description: 'Validation failed or invalid unit.',
            content: {
              'application/json': {
                schema: {
                  oneOf: [
                    { $ref: '#/components/schemas/ValidationErrorResponse' },
                    { $ref: '#/components/schemas/ErrorResponse' },
                  ],
                },
              },
            },
          },
          404: {
            description: 'Unknown FH6 version.',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } },
            },
          },
          405: {
            description: 'Only POST is supported.',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } },
            },
          },
          500: {
            description: 'Encoder bundle unavailable or internal error.',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } },
            },
          },
        },
      },
    },
    '/formatter/forza/horizon6/{version}/decode': {
      post: {
        tags: ['FH6'],
        summary: 'Decode a URL segment back into an FH6 tune payload.',
        description:
          'Accepts the mangled base64 URL segment (with or without the `M:` / ' +
          '`I:` unit prefix) and returns the reconstructed `FH6Setup`. Mirrors ' +
          "the SPA's URL-reading behavior: empty input yields the default " +
          'form; missing prefix is treated as Metric.',
        parameters: [versionParameter],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['encoded'],
                properties: {
                  encoded: {
                    type: 'string',
                    description:
                      'The encoded URL segment. May include the `M:` / `I:` prefix. ' +
                      'Accepts both the percent-encoded form emitted by /encode ' +
                      '(e.g. `M:N4Ig...%2F...%3D`) and the raw lz-string base64. ' +
                      'Empty string returns the default form.',
                    example: 'M:N4Ig...%2F...%3D',
                  },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Successfully decoded.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/DecodeResult' },
              },
            },
          },
          400: {
            description: 'Missing `encoded` field or the string could not be decoded.',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } },
            },
          },
          404: {
            description: 'Unknown FH6 version.',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } },
            },
          },
          405: {
            description: 'Only POST is supported.',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } },
            },
          },
          500: {
            description: 'Encoder bundle unavailable or internal error.',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } },
            },
          },
        },
      },
    },
    '/openapi.json': {
      get: {
        tags: ['Meta'],
        summary: 'Get this OpenAPI 3.1 document.',
        description:
          'Returns the API specification as JSON. Point Postman, Insomnia, ' +
          'Stoplight, or any other OpenAPI-aware tool at this URL to ' +
          'auto-generate a client or explore the API interactively.',
        responses: {
          200: {
            description: 'The OpenAPI 3.1 document.',
            content: {
              'application/json': { schema: { type: 'object' } },
            },
          },
          405: {
            description: 'Only GET is supported.',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } },
            },
          },
        },
      },
    },
  },
  components: {
    schemas: {
      FH6Setup: fh6SetupSchema,
      EncodeResult: encodeResultSchema,
      DecodeResult: decodeResultSchema,
      ValidationIssue: validationIssueSchema,
      ValidationErrorResponse: validationErrorResponseSchema,
      ErrorResponse: errorResponseSchema,
    },
  },
};
