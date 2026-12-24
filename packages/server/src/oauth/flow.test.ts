import { describe, expect, it } from 'vitest';

import { createApp } from '../app.ts';
import { createLogger } from '../logger.ts';
import { fakeApi, TEST_API, TEST_CREDENTIAL, testConfig } from '../test-utils.ts';
import { pkceChallenge } from './encoding.ts';
import { Sealer } from './sealer.ts';

const SECRET = 'x'.repeat(40);
const REDIRECT = 'https://chat.example.com/callback';
const VERIFIER = 'v'.repeat(64);
const challengeOf = (verifier: string) => pkceChallenge(verifier);

const login = (call: { url: URL }) => {
  if (call.url.pathname.endsWith('initlogin')) return { sess: 's', timestamp: '1' };
  if (call.url.pathname.endsWith('login')) return { access_token: 'token' };
  return undefined;
};

function app(respond: (call: { url: URL }) => unknown = login) {
  const api = fakeApi(respond);
  const logs: string[] = [];
  const app = createApp(testConfig({ oauthSecret: SECRET }), {
    fetch: api.fetch,
    logger: createLogger('debug', (_l, line) => logs.push(line)),
  });
  return { app, api, logs };
}

const form = (fields: Record<string, string>): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams(fields),
});

async function register(target: ReturnType<typeof app>['app']): Promise<string> {
  const res = await target.request('/oauth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ redirect_uris: [REDIRECT], client_name: 'Test client' }),
  });
  expect(res.status).toBe(201);
  return (await res.json<{ client_id: string }>()).client_id;
}

const authorizeParams = async (clientId: string): Promise<Record<string, string>> => ({
  response_type: 'code',
  client_id: clientId,
  redirect_uri: REDIRECT,
  code_challenge: await challengeOf(VERIFIER),
  code_challenge_method: 'S256',
  state: 'state-123',
});

describe('OAuth', () => {
  it('serves discovery metadata', async () => {
    const { app: target } = app();
    const resource = await (
      await target.request('/.well-known/oauth-protected-resource/mcp')
    ).json<{
      resource: string;
    }>();
    expect(resource.resource).toBe('http://localhost/mcp');
    const server = await (
      await target.request('/.well-known/oauth-authorization-server')
    ).json<{
      code_challenge_methods_supported: string[];
    }>();
    expect(server.code_challenge_methods_supported).toEqual(['S256']);
  });

  it('registers a client and rejects bad redirect URIs', async () => {
    const { app: target } = app();
    expect(await register(target)).toMatch(/^pg1\./);
    const bad = await target.request('/oauth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ redirect_uris: ['http://example.com/cb'] }),
    });
    expect(bad.status).toBe(400);
  });

  it('sends the browser to the consent page and describes the request', async () => {
    const { app: target } = app();
    const clientId = await register(target);
    const query = new URLSearchParams(await authorizeParams(clientId)).toString();
    const res = await target.request(`/oauth/authorize?${query}`);
    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toBe(`/connect?${query}`);
    const context = await (await target.request(`/oauth/request?${query}`)).json();
    expect(context).toEqual({ redirectHost: 'chat.example.com', defaultApiUrl: TEST_API });
  });

  it('rejects an unknown client and an unregistered redirect', async () => {
    const { app: target } = app();
    const clientId = await register(target);
    const unknown = await target.request(
      `/oauth/request?${new URLSearchParams(await authorizeParams('nope')).toString()}`,
    );
    expect(unknown.status).toBe(400);
    const badRedirect = await target.request(
      `/oauth/request?${new URLSearchParams({ ...(await authorizeParams(clientId)), redirect_uri: 'https://evil.example/cb' }).toString()}`,
    );
    expect(badRedirect.status).toBe(400);
  });

  it('issues tokens that act as the credential, and refreshes them', async () => {
    const { app: target, api } = app();
    const clientId = await register(target);
    const consent = await target.request(
      '/oauth/authorize',
      form({ ...(await authorizeParams(clientId)), apiUrl: TEST_API, credential: TEST_CREDENTIAL }),
    );
    expect(consent.status).toBe(200);
    const redirect = new URL((await consent.json<{ redirectUrl: string }>()).redirectUrl);
    expect(redirect.searchParams.get('state')).toBe('state-123');
    const code = redirect.searchParams.get('code') ?? '';
    const tokens = await (
      await target.request(
        '/oauth/token',
        form({
          grant_type: 'authorization_code',
          code,
          redirect_uri: REDIRECT,
          code_verifier: VERIFIER,
          client_id: clientId,
        }),
      )
    ).json<{ access_token: string; refresh_token: string; token_type: string; expires_in: number }>();
    expect(tokens.token_type).toBe('Bearer');
    expect(tokens.access_token).not.toContain('client-secret');
    // One login checks the credential at consent, one mints the mPG access token sealed into the access token.
    expect(api.calls.filter((c) => c.url.pathname.endsWith('auth/login'))).toHaveLength(2);

    const refreshed = await (
      await target.request(
        '/oauth/token',
        form({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token }),
      )
    ).json<{ access_token: string; error?: string }>();
    expect(refreshed.error).toBeUndefined();
    expect(refreshed.access_token).toMatch(/^pg1\./);
  });

  it('rejects a consent with a bad credential, a disallowed API or an unreachable one', async () => {
    const { app: target } = app();
    const clientId = await register(target);
    const base = { ...(await authorizeParams(clientId)), apiUrl: TEST_API };
    expect(
      (await target.request('/oauth/authorize', form({ ...base, credential: 'not-a-credential' }))).status,
    ).toBe(400);
    expect(
      (
        await target.request(
          '/oauth/authorize',
          form({ ...base, credential: TEST_CREDENTIAL, apiUrl: 'https://evil.example.org' }),
        )
      ).status,
    ).toBe(400);
    const unreachable = app(() => new Response('{}', { status: 500 }));
    const id2 = await register(unreachable.app);
    const res = await unreachable.app.request(
      '/oauth/authorize',
      form({ ...(await authorizeParams(id2)), apiUrl: TEST_API, credential: TEST_CREDENTIAL }),
    );
    expect(res.status).toBe(400);
    const transportDown = app(() => {
      throw new TypeError('network down');
    });
    const id3 = await register(transportDown.app);
    const res3 = await transportDown.app.request(
      '/oauth/authorize',
      form({ ...(await authorizeParams(id3)), apiUrl: TEST_API, credential: TEST_CREDENTIAL }),
    );
    expect(res3.status).toBe(400);
  });

  it('rejects a bad code, a wrong verifier, a wrong redirect and a bad refresh token', async () => {
    const { app: target } = app();
    const clientId = await register(target);
    const consent = await target.request(
      '/oauth/authorize',
      form({ ...(await authorizeParams(clientId)), apiUrl: TEST_API, credential: TEST_CREDENTIAL }),
    );
    const code =
      new URL((await consent.json<{ redirectUrl: string }>()).redirectUrl).searchParams.get('code') ?? '';
    const badVerifier = await target.request(
      '/oauth/token',
      form({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT, code_verifier: 'w'.repeat(64) }),
    );
    expect((await badVerifier.json<{ error: string }>()).error).toBe('invalid_grant');
    const badRedirect = await target.request(
      '/oauth/token',
      form({
        grant_type: 'authorization_code',
        code,
        redirect_uri: 'https://other.example/cb',
        code_verifier: VERIFIER,
      }),
    );
    expect((await badRedirect.json<{ error: string }>()).error).toBe('invalid_grant');
    const badCode = await target.request(
      '/oauth/token',
      form({
        grant_type: 'authorization_code',
        code: 'nope',
        redirect_uri: REDIRECT,
        code_verifier: VERIFIER,
      }),
    );
    expect((await badCode.json<{ error: string }>()).error).toBe('invalid_grant');
    const badRefresh = await target.request(
      '/oauth/token',
      form({ grant_type: 'refresh_token', refresh_token: 'nope' }),
    );
    expect((await badRefresh.json<{ error: string }>()).error).toBe('invalid_grant');
    const badGrant = await target.request('/oauth/token', form({ grant_type: 'password' }));
    expect((await badGrant.json<{ error: string }>()).error).toBe('invalid_request');
  });

  it('refuses a refresh token issued to another client', async () => {
    const { app: target } = app();
    const clientId = await register(target);
    const consent = await target.request(
      '/oauth/authorize',
      form({ ...(await authorizeParams(clientId)), apiUrl: TEST_API, credential: TEST_CREDENTIAL }),
    );
    const code =
      new URL((await consent.json<{ redirectUrl: string }>()).redirectUrl).searchParams.get('code') ?? '';
    const tokens = await (
      await target.request(
        '/oauth/token',
        form({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT, code_verifier: VERIFIER }),
      )
    ).json<{ refresh_token: string }>();
    const res = await target.request(
      '/oauth/token',
      form({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token, client_id: 'other' }),
    );
    expect((await res.json<{ error: string }>()).error).toBe('invalid_grant');
  });

  it('rejects a sealed access token that is not an access token', async () => {
    const { app: target } = app();
    const sealer = new Sealer(SECRET);
    const forged = await sealer.seal('refresh', { mpgClientId: 'a', mpgClientSecret: 'b', apiUrl: TEST_API });
    const res = await target.request('/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        Authorization: `Bearer ${forged}`,
      },
      body: '{}',
    });
    expect(res.status).toBe(401);
  });
});
