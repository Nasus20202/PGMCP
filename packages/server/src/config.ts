import * as z from 'zod/v4';

import type { LogLevel } from './logger.ts';

export const DEFAULT_API_URL = 'https://mobile.pg.edu.pl/api/';

/** Wildcard for ALLOWED_API_HOSTS: any public https host. */
export const ANY_HOST = '*';

const MIN_OAUTH_SECRET_LENGTH = 32;

const envSchema = z.object({
  PG_API_URL: z.url({ protocol: /^https?$/ }).default(DEFAULT_API_URL),
  ALLOWED_API_HOSTS: z.string().default(ANY_HOST),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  OAUTH_SECRET: z.string().min(MIN_OAUTH_SECRET_LENGTH).optional(),
});

export interface AppConfig {
  /** Default mPG API base URL; callers may override it with the URL header. */
  apiUrl: string;
  /** Hosts callers may select. Empty means only the default API's host; "*" means any public https host. */
  allowedHosts: readonly string[];
  /** Permit http and non-public hosts. For tests and local development only. */
  allowInsecureApis: boolean;
  logLevel: LogLevel;
  /** Key for the OAuth tokens (see `oauth/`). Without it OAuth is off and only raw credentials work. */
  oauthSecret?: string | undefined;
}

/** Reads and validates the Worker's environment bindings. Throws with a readable message when invalid. */
export function loadConfig(
  env: Partial<Record<keyof z.input<typeof envSchema>, string | undefined>>,
): AppConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) throw new Error(`Invalid configuration: ${z.prettifyError(parsed.error)}`);
  return {
    apiUrl: parsed.data.PG_API_URL,
    allowedHosts: parsed.data.ALLOWED_API_HOSTS.split(',')
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean),
    allowInsecureApis: false,
    logLevel: parsed.data.LOG_LEVEL,
    oauthSecret: parsed.data.OAUTH_SECRET,
  };
}
