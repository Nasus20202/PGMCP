import { describe, expect, it } from 'vitest';

import { ApiNotAllowedError, ApiPolicy } from './api-policy.ts';

const policy = (overrides: Partial<ConstructorParameters<typeof ApiPolicy>[0]> = {}) =>
  new ApiPolicy({
    apiUrl: 'https://mobile.pg.edu.pl/api/',
    allowedHosts: ['*'],
    allowInsecureApis: false,
    ...overrides,
  });

describe('ApiPolicy', () => {
  it('accepts the default API and any public https host with a wildcard', () => {
    const p = policy();
    expect(p.defaultUrl).toBe('https://mobile.pg.edu.pl/api/');
    expect(p.validate('https://mobile.pg.edu.pl/api')).toBe('https://mobile.pg.edu.pl/api/');
    expect(p.validate('https://api.example.org')).toBe('https://api.example.org/');
  });

  it('allows only the listed hosts, and only the default host when none are listed', () => {
    expect(policy({ allowedHosts: [] }).validate('https://mobile.pg.edu.pl/api/')).toBe(
      'https://mobile.pg.edu.pl/api/',
    );
    expect(() => policy({ allowedHosts: [] }).validate('https://other.example.org/')).toThrow(
      ApiNotAllowedError,
    );
    expect(policy({ allowedHosts: ['other.example.org'] }).validate('https://other.example.org/')).toBe(
      'https://other.example.org/',
    );
  });

  it('refuses http, credentials, queries, fragments and private hosts', () => {
    const p = policy();
    for (const raw of [
      'http://mobile.pg.edu.pl/api/',
      'https://user:pass@mobile.pg.edu.pl/api/',
      'https://mobile.pg.edu.pl/api/?x=1',
      'https://mobile.pg.edu.pl/api/#x',
      'https://localhost/api/',
      'https://127.0.0.1/api/',
      'https://10.0.0.1/api/',
      'https://api.local/',
      'not a url',
    ]) {
      expect(() => p.validate(raw), raw).toThrow(ApiNotAllowedError);
    }
  });

  it('allows http and private hosts only when insecure is on', () => {
    const p = policy({ allowInsecureApis: true, allowedHosts: ['*'] });
    expect(p.validate('http://127.0.0.1:8787/api')).toBe('http://127.0.0.1:8787/api/');
  });

  it('resolves the header value, falling back to the default', () => {
    const p = policy();
    expect(p.resolve(undefined)).toBe(p.defaultUrl);
    expect(p.resolve('  ')).toBe(p.defaultUrl);
    expect(p.resolve('https://api.example.org/')).toBe('https://api.example.org/');
  });
});
