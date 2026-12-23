import { describe, expect, it } from 'vitest';

import { decodeCredential, encodeCredential, isCredential } from './credential.ts';

describe('credential', () => {
  it('round-trips a client id and secret', () => {
    const credential = {
      clientId: '9fMBQfWcopJERbQfMBCZgjYomDlwBA//RTzjCL/UlbU=',
      clientSecret: 'ARM/fA+9krf2bhWy=',
    };
    const encoded = encodeCredential(credential);
    expect(encoded).toMatch(/^pgc1\.[A-Za-z0-9_-]+$/);
    expect(encoded).not.toContain('ARM/fA');
    expect(decodeCredential(encoded)).toEqual(credential);
  });

  it('rejects anything that is not a credential', () => {
    expect(decodeCredential('pg1.sealed')).toBeUndefined();
    expect(decodeCredential('pgc1.!!!')).toBeUndefined();
    expect(decodeCredential('pgc1.')).toBeUndefined();
    expect(decodeCredential(`${encodeCredential({ clientId: 'a', clientSecret: 'b' })}x`)).toBeUndefined();
  });

  it('rejects a credential with an empty or missing field', () => {
    const raw = (value: unknown) =>
      `pgc1.${btoa(JSON.stringify(value)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')}`;
    expect(decodeCredential(raw({ clientId: '', clientSecret: 'b' }))).toBeUndefined();
    expect(decodeCredential(raw({ clientId: 'a' }))).toBeUndefined();
    expect(decodeCredential(raw({ clientId: 1, clientSecret: 'b' }))).toBeUndefined();
  });

  it('recognises the prefix', () => {
    expect(isCredential(encodeCredential({ clientId: 'a', clientSecret: 'b' }))).toBe(true);
    expect(isCredential('pg1.abc')).toBe(false);
  });
});
