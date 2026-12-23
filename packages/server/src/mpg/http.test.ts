import { describe, expect, it } from 'vitest';

import { MpgTransportError } from './errors.ts';
import { parseJson, readText, send } from './http.ts';

const fetchOnce =
  (response: Response | Error): typeof fetch =>
  () => {
    if (response instanceof Error) return Promise.reject(response);
    return Promise.resolve(response.clone());
  };

describe('send', () => {
  it('returns the response and never follows redirects', async () => {
    let seen: RequestInit | undefined;
    const doFetch = ((_url: string, init: RequestInit) => {
      seen = init;
      return Promise.resolve(new Response('{}', { status: 200 }));
    }) as typeof fetch;
    const res = await send(doFetch, 'https://api.example/x');
    expect(res.status).toBe(200);
    expect(seen?.redirect).toBe('manual');
  });

  it('retries once on Cloudflare 522, which never reached the server', async () => {
    let calls = 0;
    const doFetch = (() => {
      calls += 1;
      return Promise.resolve(new Response('', { status: calls === 1 ? 522 : 200 }));
    }) as typeof fetch;
    expect((await send(doFetch, 'https://api.example/x')).status).toBe(200);
    expect(calls).toBe(2);
  });

  it('turns a network failure into a transport error', async () => {
    await expect(send(fetchOnce(new TypeError('failed')), 'https://api.example/x')).rejects.toBeInstanceOf(
      MpgTransportError,
    );
  });

  it('refuses a redirect', async () => {
    const res = new Response(null, { status: 302, headers: { Location: 'https://evil.example' } });
    await expect(send(fetchOnce(res), 'https://api.example/x')).rejects.toThrow(/redirected/);
  });
});

describe('readText', () => {
  it('reads the body', async () => {
    expect(await readText(new Response('hello'), 100)).toBe('hello');
  });

  it('refuses a body over the limit', async () => {
    const big = new Response('x'.repeat(200));
    await expect(readText(big, 100)).rejects.toThrow(/more than/);
  });

  it('returns empty for a bodyless response', async () => {
    const res = new Response(null, { status: 204 });
    expect(await readText(res, 100)).toBe('');
  });
});

describe('parseJson', () => {
  it('parses JSON', () => {
    expect(parseJson('{"a":1}')).toEqual({ a: 1 });
  });

  it('throws a transport error on anything else', () => {
    expect(() => parseJson('<html>')).toThrow(MpgTransportError);
  });
});
