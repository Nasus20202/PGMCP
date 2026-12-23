import { describe, expect, it } from 'vitest';

import { normalizeApiUrl } from './api-url.ts';

describe('normalizeApiUrl', () => {
  it('adds exactly one trailing slash', () => {
    expect(normalizeApiUrl('https://x.test/api')).toBe('https://x.test/api/');
    expect(normalizeApiUrl(' https://x.test/api/// ')).toBe('https://x.test/api/');
  });
});
