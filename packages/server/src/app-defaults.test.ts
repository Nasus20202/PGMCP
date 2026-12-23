import { describe, expect, it } from 'vitest';

import { createApp } from './app.ts';
import { testConfig } from './test-utils.ts';

describe('createApp defaults', () => {
  it('builds an app with no deps: silent logger and the global fetch', async () => {
    const app = createApp(testConfig());
    const res = await app.request('/api/config');
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ oauth: false });
  });
});
