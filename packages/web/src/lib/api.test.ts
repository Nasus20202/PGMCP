import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  checkCredential,
  fetchAuthorizeContext,
  fetchConfig,
  fetchTools,
  pairDevice,
  submitConsent,
} from './api';

function mockFetch(status: number, body: unknown) {
  const fn = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', fn);
  return fn;
}

afterEach(() => vi.unstubAllGlobals());

describe('fetchTools', () => {
  it('returns the tools array', async () => {
    mockFetch(200, { tools: [{ name: 'a', description: 'd', readOnly: true, inputSchema: {} }] });
    expect(await fetchTools()).toHaveLength(1);
  });

  it('surfaces backend errors', async () => {
    mockFetch(500, { error: 'tool catalog unavailable' });
    await expect(fetchTools()).rejects.toThrow('tool catalog unavailable');
  });

  it('falls back to the status when the body is not JSON', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('boom', { status: 502 })));
    await expect(fetchTools()).rejects.toThrow('502');
  });
});

describe('fetchConfig', () => {
  it('reads the default API', async () => {
    mockFetch(200, { apiUrl: 'https://mobile.pg.edu.pl/api/', oauth: true });
    expect(await fetchConfig()).toEqual({ apiUrl: 'https://mobile.pg.edu.pl/api/', oauth: true });
  });
});

describe('pairDevice', () => {
  it('posts the link and returns the credential', async () => {
    const fetchMock = mockFetch(200, { credential: 'pgc1.abc' });
    expect(await pairDevice('mojapg://?n=1,abc', 'laptop')).toBe('pgc1.abc');
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('/api/pair');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(init?.body as string)).toEqual({ link: 'mojapg://?n=1,abc', device: 'laptop' });
  });

  it('leaves the device out when it is not given', async () => {
    const fetchMock = mockFetch(200, { credential: 'pgc1.abc' });
    await pairDevice('mojapg://?n=1,abc');
    expect(JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string)).toEqual({ link: 'mojapg://?n=1,abc' });
  });

  it('sends the API header when one is given', async () => {
    const fetchMock = mockFetch(200, { credential: 'pgc1.abc' });
    await pairDevice('mojapg://?n=1,abc', undefined, 'https://api.example.org/');
    expect((fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>)['X-PG-API-URL']).toBe(
      'https://api.example.org/',
    );
  });

  it('throws the backend message on failure', async () => {
    mockFetch(400, { error: 'mPG rejected the pairing link.' });
    await expect(pairDevice('mojapg://?n=1,abc')).rejects.toThrow('mPG rejected the pairing link.');
  });
});

describe('checkCredential', () => {
  it('posts the credential and resolves on success', async () => {
    const fetchMock = mockFetch(200, { ok: true });
    await expect(checkCredential('pgc1.abc')).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/check');
  });

  it('sends the API header when one is given', async () => {
    const fetchMock = mockFetch(200, { ok: true });
    await checkCredential('pgc1.abc', 'https://api.example.org/');
    expect((fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>)['X-PG-API-URL']).toBe(
      'https://api.example.org/',
    );
  });

  it('throws the backend message on failure', async () => {
    mockFetch(400, { error: 'The credential was rejected.' });
    await expect(checkCredential('pgc1.abc')).rejects.toThrow('The credential was rejected.');
  });
});

describe('OAuth consent', () => {
  it('reads the request context with the query as given', async () => {
    const fetchMock = mockFetch(200, {
      redirectHost: 'claude.ai',
      defaultApiUrl: 'https://mobile.pg.edu.pl/api/',
    });
    expect(await fetchAuthorizeContext('?a=1')).toMatchObject({ redirectHost: 'claude.ai' });
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/oauth/request?a=1');
  });

  it('submits the form and returns where to go next', async () => {
    const fetchMock = mockFetch(200, { redirectUrl: 'https://claude.ai/cb?code=x' });
    expect(await submitConsent({ apiUrl: 'https://mobile.pg.edu.pl/api/' })).toBe(
      'https://claude.ai/cb?code=x',
    );
    expect((fetchMock.mock.calls[0]?.[1]?.body as URLSearchParams).toString()).toBe(
      'apiUrl=https%3A%2F%2Fmobile.pg.edu.pl%2Fapi%2F',
    );
  });
});
