import { describe, expect, it } from 'vitest';

import { sign, signedBody } from './sign.ts';

describe('sign', () => {
  it('hashes the values in key order, whatever order the object is in', async () => {
    expect(await sign({ n: 'abc', user_id: '1409499' }, 'secret')).toBe(
      await sign({ user_id: '1409499', n: 'abc' }, 'secret'),
    );
    // Keys sorted: n then user_id, so "abc1409499" + "secret".
    expect(await sign({ user_id: '1409499', n: 'abc' }, 'secret')).toBe(
      await sign({ a: 'abc1409499secret' }, ''),
    );
  });

  it('matches a known SHA-256 vector', async () => {
    // sha256("abc") = ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad
    expect(await sign({ a: 'abc' }, '')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('stringifies numbers and booleans the way the app does', async () => {
    expect(await sign({ a: 1, b: true }, '')).toBe(await sign({ a: '1', b: 'true' }, ''));
  });

  it('adds the hash to the body without changing the other parameters', async () => {
    const body = await signedBody({ client_id: 'x' }, 'secret');
    expect(body).toEqual({ client_id: 'x', hash: await sign({ client_id: 'x' }, 'secret') });
  });
});
