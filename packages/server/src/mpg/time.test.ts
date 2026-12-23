import { describe, expect, it } from 'vitest';

import { warsawIso, warsawIsoFromNaive } from './time.ts';

describe('warsawIso', () => {
  it('renders winter time with +01:00 and summer time with +02:00', () => {
    expect(warsawIso(1797235200)).toBe('2026-12-14T09:00:00+01:00');
    expect(warsawIso(Date.parse('2026-07-01T07:00:00Z') / 1000)).toBe('2026-07-01T09:00:00+02:00');
  });

  it('handles the clock changes in March and October', () => {
    // 2026-03-29 02:00 Warsaw jumps to 03:00; 01:59+01:00 is 00:59Z and 03:00+02:00 is 01:00Z.
    expect(warsawIso(Date.parse('2026-03-29T00:59:00Z') / 1000)).toBe('2026-03-29T01:59:00+01:00');
    expect(warsawIso(Date.parse('2026-03-29T01:00:00Z') / 1000)).toBe('2026-03-29T03:00:00+02:00');
    // 2026-10-25 03:00 Warsaw falls back to 02:00; 02:59+02:00 is 00:59Z and 02:00+01:00 is 01:00Z.
    expect(warsawIso(Date.parse('2026-10-25T00:59:00Z') / 1000)).toBe('2026-10-25T02:59:00+02:00');
    expect(warsawIso(Date.parse('2026-10-25T01:00:00Z') / 1000)).toBe('2026-10-25T02:00:00+01:00');
  });
});

describe('warsawIsoFromNaive', () => {
  it('reads a naive mPG timestamp as Warsaw wall-clock time', () => {
    expect(warsawIsoFromNaive('2026-12-21 09:11:23')).toBe('2026-12-21T09:11:23+01:00');
    expect(warsawIsoFromNaive('2026-07-01 09:00:00')).toBe('2026-07-01T09:00:00+02:00');
  });

  it('settles the offset across a clock change', () => {
    expect(warsawIsoFromNaive('2026-03-29 02:30:00')).toBe('2026-03-29T03:30:00+02:00');
    expect(warsawIsoFromNaive('2026-10-25 02:30:00')).toBe('2026-10-25T02:30:00+01:00');
  });

  it('returns text that is not a date unchanged', () => {
    expect(warsawIsoFromNaive('not a date')).toBe('not a date');
  });
});
