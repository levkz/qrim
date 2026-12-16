import { describe, expect, test } from 'bun:test';
import { ProblemDetailsSchema, ServerCapabilitiesSchema } from '@qrim/shared';
import { z } from 'zod';
import { createApp } from './app';
import { createLogger } from './lib/logger';
import { DEFAULT_CAPABILITIES } from './modules/system';

const HealthSchema = z.object({
  status: z.literal('ok'),
  timestamp: z.string().datetime(),
});

const OpenApiDocSchema = z
  .object({
    openapi: z.string(),
    info: z.object({
      title: z.string(),
      version: z.string(),
    }),
  })
  .passthrough();

function makeTestApp(): ReturnType<typeof createApp> {
  return createApp({
    corsOrigin: 'http://localhost:3000',
    logger: createLogger('test'),
    capabilities: DEFAULT_CAPABILITIES,
  });
}

describe('Qrim API app', () => {
  test('GET /v1/health returns 200 with ok status and timestamp', async () => {
    const app = makeTestApp();
    const res = await app.request('/v1/health');

    expect(res.status).toBe(200);
    const body = HealthSchema.parse(await res.json());
    expect(body.status).toBe('ok');
  });

  test('GET /v1/capabilities returns 200 with ServerCapabilities and Cache-Control header', async () => {
    const app = makeTestApp();
    const res = await app.request('/v1/capabilities');

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('public, max-age=60');
    const body = ServerCapabilitiesSchema.parse(await res.json());
    expect(body).toEqual(DEFAULT_CAPABILITIES);
  });

  test('GET /openapi.json returns 200 with OpenAPI 3.1.0 document', async () => {
    const app = makeTestApp();
    const res = await app.request('/openapi.json');

    expect(res.status).toBe(200);
    const doc = OpenApiDocSchema.parse(await res.json());
    expect(doc.openapi).toBe('3.1.0');
  });

  test('GET /v1/nonexistent returns 404 RFC 9457 application/problem+json', async () => {
    const app = makeTestApp();
    const res = await app.request('/v1/nonexistent');

    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
    const problem = ProblemDetailsSchema.parse(await res.json());
    expect(problem.status).toBe(404);
    expect(problem.code).toBe('NOT_FOUND');
    expect(problem.requestId.length).toBeGreaterThan(0);
  });
});
