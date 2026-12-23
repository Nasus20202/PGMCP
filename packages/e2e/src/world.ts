import { type RunningWorker, startWorker } from '@mcp-commons/e2e';
import { afterAll, beforeAll, beforeEach, inject } from 'vitest';

import { mockApis, type MockMpg, type MockNetwork } from './mock/api.ts';
import { API_URL } from './mock/data.ts';

export interface World {
  worker: RunningWorker;
  network: MockNetwork;
  /** The Worker's default mPG API. */
  api: MockMpg;
  /** A second API, which callers may select when the Worker allows it. */
  other: MockMpg;
}

/**
 * Starts the real Worker with mock mPG APIs behind it for the tests of the enclosing `describe`, and resets the
 * mocks between tests (and, with `clearLogs`, the Worker's captured log lines). The returned object is filled in
 * once the Worker is up.
 */
export function useWorld(env: Record<string, string> = {}, options: { clearLogs?: boolean } = {}): World {
  const world = mockApis() as World;

  beforeAll(async () => {
    world.worker = await startWorker({
      bundleDir: inject('bundleDir'),
      name: 'pg-mcp',
      network: world.network,
      defaults: { PG_API_URL: API_URL, ALLOWED_API_HOSTS: '' },
      env,
    });
  });
  afterAll(async () => {
    await world.worker.stop();
  });
  beforeEach(async () => {
    world.network.reset();
    if (options.clearLogs) await world.worker.clearLogs();
  });
  return world;
}
