import { describe, expect, it } from 'vitest';

import { createApp } from '../app.ts';
import { createLogger } from '../logger.ts';
import { fakeApi, TEST_API, TEST_CREDENTIAL, testConfig } from '../test-utils.ts';

const PAIR_LINK = 'mojapg://?n=1409499,bKf3UgYhedEUS4FC5PWZ4GAfGZEEERZbDZ7IR+JcNdE=';

function appWith(respond: (call: { url: URL; body: unknown }) => unknown, config = testConfig()) {
  const api = fakeApi(respond);
  const logs: string[] = [];
  const app = createApp(config, {
    fetch: api.fetch,
    logger: createLogger('debug', (_l, line) => logs.push(line)),
  });
  return { app, api, logs };
}

const json = (body: unknown) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

describe('the setup page API', () => {
  it('GET /api/config names the API and reports OAuth as off', async () => {
    const { app } = appWith(() => ({}));
    const res = await app.request('/api/config');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ apiUrl: TEST_API, oauth: false });
  });

  it('GET /api/tools lists the tools without needing a credential', async () => {
    const { app, api } = appWith(() => ({}));
    const res = await app.request('/api/tools');
    const { tools } = await res.json<{ tools: { name: string; readOnly: boolean }[] }>();
    expect(tools.length).toBeGreaterThan(10);
    expect(tools.every((t) => t.readOnly)).toBe(true);
    expect(api.calls).toHaveLength(0);
  });

  describe('POST /api/pair', () => {
    it('pairs a device and returns an encoded credential', async () => {
      const { app, api, logs } = appWith((call) =>
        call.url.pathname.endsWith('initpairing')
          ? { sess: 's', timestamp: '1' }
          : { client_id: 'cid', client_secret: 'csec' },
      );
      const res = await app.request('/api/pair', json({ link: PAIR_LINK }));
      expect(res.status).toBe(200);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      const body = await res.json<{ credential: string }>();
      expect(body.credential).toMatch(/^pgc1\./);
      expect(api.calls[1]?.body).toMatchObject({
        user_id: '1409499',
        n: 'bKf3UgYhedEUS4FC5PWZ4GAfGZEEERZbDZ7IR+JcNdE=',
        device: 'pg-mcp',
      });
      expect(logs.join('\n')).toContain('device paired');
      expect(logs.join('\n')).not.toContain('bKf3UgYhedEUS4FC5PWZ4GAfGZEEERZbDZ7IR');
    });

    it('rejects a link that is not a pairing link', async () => {
      const { app, api } = appWith(() => ({}));
      const res = await app.request('/api/pair', json({ link: 'https://example.com/?n=1,abc' }));
      expect(res.status).toBe(400);
      expect(api.calls).toHaveLength(0);
    });

    it('reports a rejected pairing as a 400', async () => {
      const { app } = appWith(() => new Response('{}', { status: 500 }));
      const res = await app.request('/api/pair', json({ link: PAIR_LINK }));
      expect(res.status).toBe(400);
      expect((await res.json<{ error: string }>()).error).toMatch(/expired/);
    });

    it('rejects an API the policy does not allow', async () => {
      const { app, api } = appWith(() => ({}));
      const res = await app.request('/api/pair', {
        ...json({ link: PAIR_LINK }),
        headers: { 'Content-Type': 'application/json', 'X-PG-API-URL': 'https://evil.example.org' },
      });
      expect(res.status).toBe(400);
      expect(api.calls).toHaveLength(0);
    });

    it('rejects malformed and oversized bodies', async () => {
      const { app, api } = appWith(() => ({}));
      expect(
        (
          await app.request('/api/pair', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: 'nope',
          })
        ).status,
      ).toBe(400);
      expect((await app.request('/api/pair', json({ link: 'x'.repeat(10_000) }))).status).toBe(413);
      expect(api.calls).toHaveLength(0);
    });
  });

  describe('POST /api/check', () => {
    it('accepts a working credential', async () => {
      const { app } = appWith((call) =>
        call.url.pathname.endsWith('initlogin') ? { sess: 's', timestamp: '1' } : { access_token: 't' },
      );
      const res = await app.request('/api/check', json({ credential: TEST_CREDENTIAL }));
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true });
    });

    it('rejects a credential that does not decode', async () => {
      const { app, api } = appWith(() => ({}));
      const res = await app.request('/api/check', json({ credential: 'nope' }));
      expect(res.status).toBe(400);
      expect(api.calls).toHaveLength(0);
    });

    it('reports a rejected credential as a 400', async () => {
      const { app } = appWith(() => new Response('{}', { status: 500 }));
      const res = await app.request('/api/check', json({ credential: TEST_CREDENTIAL }));
      expect(res.status).toBe(400);
      expect((await res.json<{ error: string }>()).error).toMatch(/rejected/);
    });
  });

  it('answers unknown paths with a JSON 404', async () => {
    const { app } = appWith(() => ({}));
    const res = await app.request('/api/nope');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Not found' });
  });
});
