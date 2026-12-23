import { ApiPolicy as SharedPolicy } from '@mcp-commons/worker';

import type { AppConfig } from './config.ts';

export { ANY_HOST, ApiNotAllowedError, normalizeApiUrl } from '@mcp-commons/worker';

/**
 * Decides which mPG API base URLs a caller may point the Worker at. Without it, a caller-supplied URL would turn
 * the Worker into an open HTTP proxy. The rules are the shared ones; only the wording names mPG.
 */
export class ApiPolicy extends SharedPolicy {
  constructor(config: Pick<AppConfig, 'apiUrl' | 'allowedHosts' | 'allowInsecureApis'>) {
    super({ ...config, label: 'mPG API' });
  }
}
