import { McpClient } from '@mcp-commons/e2e';
import type { ConfigResponse, ErrorResponse, PairResponse, ToolsResponse } from '@pg-mcp/shared';
import { describe, expect, it } from 'vitest';

import { ALICE_CREDENTIAL, ALICE_PAIRING_LINK, API_URL, OTHER_API_URL } from './mock/data.ts';
import { useWorld } from './world.ts';

describe('the setup page API', () => {
  const world = useWorld({ ALLOWED_API_HOSTS: '' }, { clearLogs: true });
  const pair = (body: unknown) =>
    world.worker.fetch('/api/pair', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });

  it('GET /api/config names the default API and reports OAuth as off', async () => {
    const res = await world.worker.fetch('/api/config');
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toContain('max-age');
    expect((await res.json()) as ConfigResponse).toEqual({ apiUrl: API_URL, oauth: false });
  });

  it('GET /api/tools lists the same tools as the MCP endpoint, without needing a credential', async () => {
    const res = await world.worker.fetch('/api/tools');
    const { tools } = (await res.json()) as ToolsResponse;
    const mcp = await McpClient.bearer(world.worker, ALICE_CREDENTIAL).listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(mcp.map((t) => t.name).sort());
    for (const tool of tools) {
      const listed = mcp.find((t) => t.name === tool.name);
      expect(listed?.annotations?.readOnlyHint, tool.name).toBe(tool.readOnly);
    }
    expect(world.api.requests).toHaveLength(0);
  });

  describe('POST /api/pair', () => {
    it('pairs a device and returns a credential that then works on /mcp', async () => {
      const res = await pair({ link: ALICE_PAIRING_LINK, device: 'e2e-laptop' });
      expect(res.status).toBe(200);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      const { credential } = (await res.json()) as PairResponse;
      expect(credential).toMatch(/^pgc1\./);
      expect(world.api.requests.map((r) => r.url.pathname)).toEqual([
        '/api/auth/initpairing',
        '/api/auth/pairing',
      ]);
      expect(world.api.requests[1]?.body).toMatchObject({ user_id: '1409499', device: 'e2e-laptop' });

      expect(await McpClient.bearer(world.worker, credential).json('list_studies')).toMatchObject({
        count: 2,
      });
    });

    it('rejects a link that is not a pairing link, without contacting the API', async () => {
      const res = await pair({ link: 'https://example.com/?n=1,abc' });
      expect(res.status).toBe(400);
      expect(world.api.requests).toHaveLength(0);
    });

    it('reports an expired pairing link as a 400', async () => {
      world.api.pairings.length = 0;
      const res = await pair({ link: ALICE_PAIRING_LINK });
      expect(res.status).toBe(400);
      expect(((await res.json()) as ErrorResponse).error).toMatch(/expired/);
    });

    it('reports an unreachable API as a 400', async () => {
      world.api.down = true;
      expect((await pair({ link: ALICE_PAIRING_LINK })).status).toBe(400);
    });

    it('never contacts an API the policy does not allow', async () => {
      const res = await world.worker.fetch('/api/pair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-PG-API-URL': 'https://evil.example.org' },
        body: JSON.stringify({ link: ALICE_PAIRING_LINK }),
      });
      expect(res.status).toBe(400);
      expect(world.network.stray).toEqual([]);
    });

    it('never logs the pairing token or the new credential', async () => {
      const res = await pair({ link: ALICE_PAIRING_LINK });
      const { credential } = (await res.json()) as PairResponse;
      const raw = await world.worker.rawLogs();
      expect(raw).toContain('device paired');
      expect(raw).not.toContain('bKf3UgYhedEUS4FC5PWZ4GAfGZEEERZbDZ7IR');
      expect(raw).not.toContain(credential);
    });

    it('rejects malformed and oversized bodies without contacting the API', async () => {
      for (const body of ['nope', { link: '' }]) expect((await pair(body)).status).toBe(400);
      expect((await pair({ link: 'x'.repeat(10_000) })).status).toBe(413);
      expect(world.api.requests).toHaveLength(0);
    });
  });

  describe('POST /api/check', () => {
    const check = (credential: string) =>
      world.worker.fetch('/api/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential }),
      });

    it('accepts a working credential', async () => {
      const res = await check(ALICE_CREDENTIAL);
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true });
    });

    it('rejects a credential that does not decode', async () => {
      expect((await check('nope')).status).toBe(400);
    });

    it('reports a rejected credential as a 400', async () => {
      world.api.down = true;
      const res = await check(ALICE_CREDENTIAL);
      expect(res.status).toBe(400);
      expect(((await res.json()) as ErrorResponse).error).toMatch(/rejected/);
    });
  });

  it('answers unknown API paths with a JSON 404', async () => {
    const res = await world.worker.fetch('/api/nope');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Not found' });
    expect((await world.worker.fetch('/api/pair')).status).toBe(404);
  });
});

describe('another API', () => {
  const world = useWorld({ ALLOWED_API_HOSTS: '*' });

  it('allows another API only when the policy allows it', async () => {
    const res = await world.worker.fetch('/api/pair', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-PG-API-URL': OTHER_API_URL },
      body: JSON.stringify({ link: ALICE_PAIRING_LINK }),
    });
    expect(res.status).toBe(200);
    expect(world.other.requests.length).toBeGreaterThan(0);
  });
});
