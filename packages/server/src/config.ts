import { configLoader } from '@mcp-commons/worker';

/** Default mPG API base URL (the backend of the mPG mobile app). */
export const DEFAULT_API_URL = 'https://mobile.pg.edu.pl/api/';

export { ANY_HOST, type AppConfig } from '@mcp-commons/worker';

const load = configLoader({ apiUrlVar: 'PG_API_URL', defaultApiUrl: DEFAULT_API_URL });

/** Reads and validates the Worker's environment bindings. Throws with a readable message when invalid. */
export const loadConfig = (env: Env | Record<string, string | undefined>) =>
  load(env as Record<string, string | undefined>);
