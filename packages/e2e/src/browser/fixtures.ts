import { browserFixtures } from '@mcp-commons/e2e';

import { mockApis } from '../mock/api.ts';

export const test = browserFixtures({
  name: 'pg-mcp',
  network: () => mockApis().network,
  env: { ALLOWED_API_HOSTS: '*' },
});

export { expect } from '@mcp-commons/e2e';
