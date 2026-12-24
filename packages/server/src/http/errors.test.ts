import type { AppEnv } from '@mcp-commons/worker';
import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import * as z from 'zod/v4';

import { ApiNotAllowedError } from '../api-policy.ts';
import { createLogger } from '../logger.ts';
import { MpgError, MpgTransportError } from '../mpg/errors.ts';
import { errorHandler, HttpError } from './errors.ts';

function appFor(error: unknown) {
  const logs: string[] = [];
  const app = new Hono<AppEnv>()
    .use(async (c, next) => {
      c.set('client', { ip: '203.0.113.1', tokenId: 'abc' });
      await next();
    })
    .get('/x', () => {
      throw error;
    })
    .onError(errorHandler(createLogger('debug', (_l, line) => logs.push(line))));
  return { app, logs };
}

describe('errorHandler', () => {
  it('answers an HttpError with its status, message and headers', async () => {
    const { app } = appFor(new HttpError(401, 'nope', { 'WWW-Authenticate': 'Bearer' }));
    const res = await app.request('/x');
    expect(res.status).toBe(401);
    expect(res.headers.get('WWW-Authenticate')).toBe('Bearer');
    expect(await res.json()).toEqual({ error: 'nope' });
  });

  it('logs a 401 and a 413 as refusals', async () => {
    const { app, logs } = appFor(new HttpError(413, 'too big'));
    await app.request('/x');
    expect(logs.join('\n')).toContain('request rejected: too large');
    const second = appFor(new HttpError(401, 'nope'));
    await second.app.request('/x');
    expect(second.logs.join('\n')).toContain('auth rejected: nope');
  });

  it('answers a disallowed API with 400', async () => {
    const { app, logs } = appFor(new ApiNotAllowedError('The mPG API URL must use https'));
    const res = await app.request('/x');
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'The mPG API URL must use https' });
    expect(logs.join('\n')).toContain('api rejected');
  });

  it('answers a validation error with a generic 400', async () => {
    const parsed = z.object({ a: z.string() }).safeParse({});
    const { app } = appFor(parsed.error);
    const res = await app.request('/x');
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Invalid request' });
  });

  it('answers an mPG error with its message and 502', async () => {
    const { app } = appFor(new MpgError(500, 'grades/student/courses', 'unpaired'));
    const res = await app.request('/x');
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'unpaired' });
  });

  it('answers a transport error with its message and 502', async () => {
    const { app } = appFor(new MpgTransportError('Could not reach the mPG API'));
    const res = await app.request('/x');
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'Could not reach the mPG API' });
  });

  it('hides an unexpected error behind a generic 500 and logs it', async () => {
    const { app, logs } = appFor(new Error('secret detail'));
    const res = await app.request('/x');
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Internal error' });
    expect(logs.join('\n')).toContain('unhandled error');
  });
});
