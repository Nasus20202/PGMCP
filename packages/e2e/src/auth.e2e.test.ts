import { McpClient, rpc } from '@mcp-commons/e2e';
import { describe, expect, it } from 'vitest';

import { ALICE_CREDENTIAL, BOB_CREDENTIAL, OTHER_API_URL } from './mock/data.ts';
import { useWorld } from './world.ts';

describe('header authentication, default API only', () => {
  const world = useWorld({ ALLOWED_API_HOSTS: '' });
  const studies = (headers: Record<string, string>) =>
    rpc(world.worker, headers, 'tools/call', { name: 'list_studies', arguments: {} });

  describe('the credential', () => {
    it('accepts Authorization: Bearer', async () => {
      const reply = await studies({ Authorization: `Bearer ${ALICE_CREDENTIAL}` });
      expect(reply.status).toBe(200);
      expect(JSON.stringify(reply.body.result)).toContain('Informatyka');
    });

    it('accepts the scheme in any case', async () => {
      expect((await studies({ Authorization: `bEaReR ${ALICE_CREDENTIAL}` })).status).toBe(200);
    });

    it('accepts X-PG-Token for clients that cannot set Authorization', async () => {
      expect((await studies({ 'X-PG-Token': BOB_CREDENTIAL })).status).toBe(200);
    });

    it('prefers Authorization over X-PG-Token', async () => {
      await studies({ Authorization: `Bearer ${ALICE_CREDENTIAL}`, 'X-PG-Token': BOB_CREDENTIAL });
      expect(world.api.requests.at(-1)?.device).toBe('alice-client-id');
    });

    it('trims whitespace around the credential', async () => {
      expect((await studies({ 'X-PG-Token': `  ${ALICE_CREDENTIAL}  ` })).status).toBe(200);
    });

    it('sends nothing from the caller to the API but the signed body', async () => {
      await studies({
        Authorization: `Bearer ${ALICE_CREDENTIAL}`,
        Cookie: 'session=abc',
        'X-Forwarded-For': '1.2.3.4',
      });
      const call = world.api.requests[0];
      expect(JSON.stringify(call)).not.toMatch(/session=abc|1\.2\.3\.4/);
    });
  });

  describe('a missing or unusable credential', () => {
    it.each([
      ['no credentials', {}],
      ['an empty Authorization header', { Authorization: '' }],
      ['a Basic Authorization header', { Authorization: 'Basic dXNlcjpwYXNz' }],
      ['"Bearer" without a credential', { Authorization: 'Bearer ' }],
      ['an empty X-PG-Token', { 'X-PG-Token': '   ' }],
    ])('answers 401 with a Bearer challenge for %s, without contacting the API', async (_name, headers) => {
      const reply = await studies(headers);
      expect(reply.status).toBe(401);
      expect(reply.headers.get('WWW-Authenticate')).toMatch(/^Bearer realm="pg-mcp"/);
      expect(reply.body.error).toMatch(/Missing mPG credential/);
      expect(world.api.requests).toHaveLength(0);
    });

    it('does not advertise OAuth when it is not configured', async () => {
      expect((await studies({})).headers.get('WWW-Authenticate')).not.toContain('resource_metadata');
    });

    it('rejects a credential that is not an mPG credential', async () => {
      const reply = await studies({ Authorization: 'Bearer not-a-credential' });
      expect(reply.status).toBe(401);
      expect(reply.body.error).toMatch(/not an mPG credential/);
    });

    it('treats a token that merely looks sealed as a raw credential when OAuth is off', async () => {
      const reply = await studies({ Authorization: 'Bearer pg1.AAAA' });
      expect(reply.status).toBe(401);
    });
  });

  it('rejects an API the policy does not allow, without contacting it', async () => {
    const reply = await studies({
      Authorization: `Bearer ${ALICE_CREDENTIAL}`,
      'X-PG-API-URL': 'https://evil.example.org',
    });
    expect(reply.status).toBe(400);
    expect(reply.body.error).toMatch(/not allowed/);
    expect(world.network.stray).toEqual([]);
  });

  it('keeps users apart: each credential acts as its own device', async () => {
    await McpClient.bearer(world.worker, ALICE_CREDENTIAL).json('list_studies');
    await McpClient.bearer(world.worker, BOB_CREDENTIAL).json('list_studies');
    const devices = world.api.requests
      .filter((r) => r.url.pathname === '/api/grades/student/courses' && r.device !== undefined)
      .map((r) => r.device);
    expect(devices).toEqual(['alice-client-id', 'bob-client-id']);
  });
});

describe('another API', () => {
  const world = useWorld({ ALLOWED_API_HOSTS: '*' });

  it('uses the API from the X-PG-API-URL header when allowed', async () => {
    const reply = await rpc(
      world.worker,
      { Authorization: `Bearer ${ALICE_CREDENTIAL}`, 'X-PG-API-URL': OTHER_API_URL },
      'tools/call',
      { name: 'list_studies', arguments: {} },
    );
    expect(reply.status).toBe(200);
    expect(world.other.requests.length).toBeGreaterThan(0);
    expect(world.api.requests).toHaveLength(0);
  });
});

describe('another API', () => {
  const world = useWorld({ ALLOWED_API_HOSTS: '*' });

  it('uses the API from the X-PG-API-URL header when allowed', async () => {
    const reply = await rpc(
      world.worker,
      { Authorization: `Bearer ${ALICE_CREDENTIAL}`, 'X-PG-API-URL': OTHER_API_URL },
      'tools/call',
      { name: 'list_studies', arguments: {} },
    );
    expect(reply.status).toBe(200);
    expect(world.other.requests.length).toBeGreaterThan(0);
    expect(world.api.requests).toHaveLength(0);
  });
});
