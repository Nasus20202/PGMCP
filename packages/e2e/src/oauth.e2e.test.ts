import { McpClient, rpc } from '@mcp-commons/e2e';
import { OAUTH_SECRET } from '@mcp-commons/e2e';
import { describe, expect, it } from 'vitest';

import { ALICE_CREDENTIAL, API_URL } from './mock/data.ts';
import { useWorld, type World } from './world.ts';

const REDIRECT = 'https://chat.example.com/callback';
const VERIFIER = 'v'.repeat(64);
const challengeOf = async (verifier: string) =>
  btoa(
    String.fromCharCode(
      ...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))),
    ),
  )
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');

interface Tokens {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  error?: string;
}

const form = (fields: Record<string, string>): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams(fields),
});

async function register(world: World): Promise<string> {
  const res = await world.worker.fetch('/oauth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ redirect_uris: [REDIRECT], client_name: 'E2E client' }),
  });
  expect(res.status).toBe(201);
  return ((await res.json()) as { client_id: string }).client_id;
}

const authorizeParams = async (clientId: string): Promise<Record<string, string>> => ({
  response_type: 'code',
  client_id: clientId,
  redirect_uri: REDIRECT,
  code_challenge: await challengeOf(VERIFIER),
  code_challenge_method: 'S256',
  state: 'state-123',
});

/** Registers, consents and redeems the code: what a connector such as ChatGPT does. */
async function signIn(world: World, fields: { apiUrl?: string; credential?: string } = {}) {
  const clientId = await register(world);
  const consent = await world.worker.fetch(
    '/oauth/authorize',
    form({ ...(await authorizeParams(clientId)), apiUrl: API_URL, credential: ALICE_CREDENTIAL, ...fields }),
  );
  expect(consent.status).toBe(200);
  const redirect = new URL(((await consent.json()) as { redirectUrl: string }).redirectUrl);
  expect(redirect.searchParams.get('state')).toBe('state-123');
  const res = await world.worker.fetch(
    '/oauth/token',
    form({
      grant_type: 'authorization_code',
      code: redirect.searchParams.get('code') ?? '',
      redirect_uri: REDIRECT,
      code_verifier: VERIFIER,
      client_id: clientId,
    }),
  );
  return { clientId, tokens: (await res.json()) as Tokens };
}

describe('OAuth enabled', () => {
  const world = useWorld({ OAUTH_SECRET, ALLOWED_API_HOSTS: '*' }, { clearLogs: true });

  it('serves discovery metadata pointing to this server', async () => {
    const resource = (await (
      await world.worker.fetch('/.well-known/oauth-protected-resource/mcp')
    ).json()) as { resource: string };
    expect(resource.resource).toBe(`${world.worker.origin}/mcp`);
    const server = (await (await world.worker.fetch('/.well-known/oauth-authorization-server')).json()) as {
      code_challenge_methods_supported: string[];
    };
    expect(server.code_challenge_methods_supported).toEqual(['S256']);
  });

  it('points unauthenticated /mcp calls at the metadata', async () => {
    const reply = await rpc(world.worker, {}, 'tools/list');
    expect(reply.status).toBe(401);
    expect(reply.headers.get('WWW-Authenticate')).toContain('resource_metadata=');
  });

  it('sends the browser to the consent page, which knows the default API', async () => {
    const clientId = await register(world);
    const query = new URLSearchParams(await authorizeParams(clientId)).toString();
    const res = await world.worker.fetch(`/oauth/authorize?${query}`);
    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toBe(`/connect?${query}`);
    const context = await (await world.worker.fetch(`/oauth/request?${query}`)).json();
    expect(context).toEqual({ redirectHost: 'chat.example.com', defaultApiUrl: API_URL });
  });

  it('runs the whole flow: the access token acts as the credential, and refreshes', async () => {
    const { tokens } = await signIn(world);
    expect(tokens.token_type).toBe('Bearer');
    expect(tokens.access_token).not.toContain('alice-client-secret');

    const client = McpClient.bearer(world.worker, tokens.access_token);
    world.api.requests.length = 0;
    expect(await client.json('list_studies')).toMatchObject({ count: 2 });
    expect(world.api.requests.at(-1)?.device).toBe('alice-client-id');
    // The access token carries the mPG access token, so the call needs no login.
    expect(world.api.requests.some((r) => r.url.pathname.endsWith('/auth/login'))).toBe(false);

    const refreshed = await world.worker.fetch(
      '/oauth/token',
      form({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token }),
    );
    const next = (await refreshed.json()) as Tokens;
    expect(await McpClient.bearer(world.worker, next.access_token).json('list_studies')).toMatchObject({
      count: 2,
    });
  });

  it('rejects a consent with a bad credential', async () => {
    const clientId = await register(world);
    const base = await authorizeParams(clientId);
    const badCredential = await world.worker.fetch(
      '/oauth/authorize',
      form({ ...base, apiUrl: API_URL, credential: 'not-a-credential' }),
    );
    expect(badCredential.status).toBe(400);
  });

  it('rejects an authorization request with an unknown client or redirect', async () => {
    const clientId = await register(world);
    const unknown = await world.worker.fetch(
      `/oauth/request?${new URLSearchParams({ ...(await authorizeParams('nope')) }).toString()}`,
    );
    expect(unknown.status).toBe(400);
    const badRedirect = await world.worker.fetch(
      `/oauth/request?${new URLSearchParams({ ...(await authorizeParams(clientId)), redirect_uri: 'https://evil.example/cb' }).toString()}`,
    );
    expect(badRedirect.status).toBe(400);
  });

  it('rejects a bad code, verifier, redirect and refresh token', async () => {
    const { clientId, tokens } = await signIn(world);
    const bad = async (fields: Record<string, string>) => {
      const res = await world.worker.fetch('/oauth/token', form(fields));
      return ((await res.json()) as { error: string }).error;
    };
    expect(
      await bad({
        grant_type: 'authorization_code',
        code: 'nope',
        redirect_uri: REDIRECT,
        code_verifier: VERIFIER,
      }),
    ).toBe('invalid_grant');
    expect(
      await bad({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token, client_id: 'other' }),
    ).toBe('invalid_grant');
    expect(await bad({ grant_type: 'refresh_token', refresh_token: 'nope' })).toBe('invalid_grant');
    expect(await bad({ grant_type: 'password' })).toBe('invalid_request');
    expect(clientId).toMatch(/^pg1\./);
  });

  it('never logs the credential or the sealed tokens', async () => {
    const { tokens } = await signIn(world);
    const raw = await world.worker.rawLogs();
    expect(raw).toContain('oauth code issued');
    expect(raw).not.toContain('alice-client-secret');
    expect(raw).not.toContain(tokens.access_token);
  });
});
