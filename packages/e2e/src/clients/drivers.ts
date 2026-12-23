import { clientDrivers, installed } from '@mcp-commons/e2e';

export const DRIVERS = clientDrivers({ name: 'mojapg', credentialEnvVar: 'PG_CREDENTIAL' });

export { installed };
export type { ClientDriver, ClientRun } from '@mcp-commons/e2e';
