import { describe, expect, it } from 'vitest';

import { ANY_HOST, DEFAULT_API_URL, loadConfig } from './config.ts';

describe('loadConfig', () => {
  it('uses the defaults', () => {
    expect(loadConfig({})).toEqual({
      apiUrl: DEFAULT_API_URL,
      allowedHosts: [ANY_HOST],
      allowInsecureApis: false,
      logLevel: 'info',
      oauthSecret: undefined,
    });
  });

  it('reads a host list and a log level', () => {
    const config = loadConfig({
      PG_API_URL: 'https://api.example.org/api/',
      ALLOWED_API_HOSTS: ' api.example.org , other.example.org ',
      LOG_LEVEL: 'debug',
      OAUTH_SECRET: 'x'.repeat(32),
    });
    expect(config.apiUrl).toBe('https://api.example.org/api/');
    expect(config.allowedHosts).toEqual(['api.example.org', 'other.example.org']);
    expect(config.logLevel).toBe('debug');
    expect(config.oauthSecret).toBe('x'.repeat(32));
  });

  it('rejects a bad URL, a short secret and an unknown log level', () => {
    expect(() => loadConfig({ PG_API_URL: 'not a url' })).toThrow(/Invalid configuration/);
    expect(() => loadConfig({ OAUTH_SECRET: 'short' })).toThrow(/Invalid configuration/);
    expect(() => loadConfig({ LOG_LEVEL: 'loud' })).toThrow(/Invalid configuration/);
  });
});
