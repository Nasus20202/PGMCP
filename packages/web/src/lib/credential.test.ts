import { describe, expect, it, vi } from 'vitest';

import { isPairingLink, resolveCredential } from './credential';

describe('resolveCredential', () => {
  it('returns a credential as it is', async () => {
    const pair = vi.fn();
    expect(await resolveCredential('  pgc1.abc  ', pair)).toBe('pgc1.abc');
    expect(pair).not.toHaveBeenCalled();
  });

  it('trades a QR pairing link for a credential', async () => {
    const pair = vi.fn().mockResolvedValue('pgc1.from-qr');
    expect(await resolveCredential('mojapg://?n=1409499,abc', pair)).toBe('pgc1.from-qr');
    expect(pair).toHaveBeenCalledWith('mojapg://?n=1409499,abc');
  });

  it('trades a CAS redirect link for a credential', async () => {
    const pair = vi.fn().mockResolvedValue('pgc1.from-cas');
    const link = 'mobilepg://connect?tid=todo&n=1409499%2Cs5jBtSFuVuJX4lubF0Vc8YJ%2FSYrUQejeE7oK0O19tHk%3D';
    expect(await resolveCredential(link, pair)).toBe('pgc1.from-cas');
    expect(pair).toHaveBeenCalledWith(link);
  });

  it('leaves anything else for the server to reject', async () => {
    const pair = vi.fn();
    expect(await resolveCredential('not a credential', pair)).toBe('not a credential');
    expect(pair).not.toHaveBeenCalled();
  });
});

describe('isPairingLink', () => {
  it('recognises both link forms', () => {
    expect(isPairingLink('mojapg://?n=1409499,abc')).toBe(true);
    expect(isPairingLink('mobilepg://connect?tid=todo&n=1,abc')).toBe(true);
    expect(isPairingLink('pgc1.abc')).toBe(false);
    expect(isPairingLink('')).toBe(false);
  });
});
