import { describe, expect, it } from 'vitest';

import { connectUrl, parsePairingLink } from './pairing.ts';

describe('parsePairingLink', () => {
  it('reads the user id and one-time token from the QR payload', () => {
    expect(parsePairingLink('mojapg://?n=1409499,bKf3UgYhedEUS4FC5PWZ4GAfGZEEERZbDZ7IR+JcNdE=')).toEqual({
      userId: '1409499',
      n: 'bKf3UgYhedEUS4FC5PWZ4GAfGZEEERZbDZ7IR+JcNdE=',
    });
  });

  it('reads the link the CAS connect page hands back to the app', () => {
    expect(
      parsePairingLink(
        'mobilepg://connect?tid=todo&n=1409499%2CG%2B9OTh%2FUgFEW%2B2EaIg0J3LWzEMfSNXdzA0lMcKy5rOE%3D',
      ),
    ).toEqual({ userId: '1409499', n: 'G+9OTh/UgFEW+2EaIg0J3LWzEMfSNXdzA0lMcKy5rOE=' });
  });

  it('accepts the exact link the CAS connect page redirects to', () => {
    expect(
      parsePairingLink(
        'mobilepg://connect?tid=todo&n=1409499%2Cs5jBtSFuVuJX4lubF0Vc8YJ%2FSYrUQejeE7oK0O19tHk%3D',
      ),
    ).toEqual({ userId: '1409499', n: 's5jBtSFuVuJX4lubF0Vc8YJ/SYrUQejeE7oK0O19tHk=' });
  });

  it('accepts a trailing fragment and the scheme in any case', () => {
    expect(parsePairingLink('MOJAPG://?n=1,abc#x')).toEqual({ userId: '1', n: 'abc' });
  });

  it.each([
    ['no query', 'mojapg://'],
    ['another scheme', 'https://example.com/?n=1,abc'],
    ['no n parameter', 'mojapg://?tid=abc'],
    ['no comma', 'mojapg://?n=1409499'],
    ['empty user', 'mojapg://?n=,abc'],
    ['empty token', 'mojapg://?n=1,'],
    ['non-numeric user', 'mojapg://?n=alice,abc'],
    ['token with spaces', 'mojapg://?n=1,a%20b'],
    ['broken encoding', 'mojapg://?n=1,%E0%A4%A'],
    ['empty', ''],
  ])('rejects %s', (_name, raw) => {
    expect(parsePairingLink(raw)).toBeUndefined();
  });
});

describe('connectUrl', () => {
  it('joins the API base and the pairing session id', () => {
    expect(connectUrl('https://mobile.pg.edu.pl/api/', 'abc')).toBe(
      'https://mobile.pg.edu.pl/api/connect/app-connect?tid=abc',
    );
    expect(connectUrl('https://mobile.pg.edu.pl/api', 'a b')).toBe(
      'https://mobile.pg.edu.pl/api/connect/app-connect?tid=a%20b',
    );
  });
});
