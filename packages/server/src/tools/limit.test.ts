import { describe, expect, it } from 'vitest';

import { limitResult, MAX_RESULT_CHARS } from './define.ts';

describe('limitResult', () => {
  it('leaves a short result alone', () => {
    expect(limitResult('{"a":1}')).toBe('{"a":1}');
  });

  it('cuts a long result and says how much there was', () => {
    const long = JSON.stringify({ items: Array.from({ length: 20_000 }, (_, i) => `item-${i}`) });
    expect(long.length).toBeGreaterThan(MAX_RESULT_CHARS);
    const out = limitResult(long);
    expect(out.length).toBeLessThanOrEqual(MAX_RESULT_CHARS);
    const parsed = JSON.parse(out) as { truncated: boolean; total_chars: number; partial: string };
    expect(parsed.truncated).toBe(true);
    expect(parsed.total_chars).toBe(long.length);
    expect(long.startsWith(parsed.partial)).toBe(true);
  });

  it('stays within the limit even when the text is all quotes and backslashes', () => {
    const long = '"\\'.repeat(MAX_RESULT_CHARS);
    const out = limitResult(long);
    expect(out.length).toBeLessThanOrEqual(MAX_RESULT_CHARS);
    expect(JSON.parse(out)).toMatchObject({ truncated: true });
  });
});
