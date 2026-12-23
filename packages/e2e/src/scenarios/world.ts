import { type RunningWorker, startWorker } from '@mcp-commons/e2e';
import { afterAll, beforeAll, beforeEach, inject } from 'vitest';

import { mockApis, type MockMpg, type MockNetwork } from '../mock/api.ts';
import { API_URL } from '../mock/data.ts';

export interface Scenario {
  worker: RunningWorker;
  network: MockNetwork;
  api: MockMpg;
  other: MockMpg;
}

/**
 * Starts the real Worker in front of the scenario mock API for the enclosing `describe`. The mock is the same
 * faithful stand-in the e2e suite uses (a signed-POST API with a login handshake and generic 500s), kept in its own
 * process here so a scenario file exercises the Worker over real HTTP against a separately deployed server.
 */
export function useScenario(env: Record<string, string> = {}): Scenario {
  const world = mockApis() as Scenario;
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
  beforeEach(() => {
    world.network.reset();
  });
  return world;
}
