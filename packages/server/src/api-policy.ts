import { normalizeApiUrl } from '@pg-mcp/shared';

import { ANY_HOST, type AppConfig } from './config.ts';

/** A caller asked for an API base URL this server will not talk to. The message is safe to show. */
export class ApiNotAllowedError extends Error {
  override name = 'ApiNotAllowedError';
}

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;
const PRIVATE_SUFFIXES = ['.localhost', '.local', '.internal'];

/**
 * Decides which mPG API base URLs a caller may point the Worker at. Without it, a caller-supplied URL would turn
 * the Worker into an open HTTP proxy.
 */
export class ApiPolicy {
  readonly defaultUrl: string;
  readonly #allowedHosts: ReadonlySet<string>;
  readonly #allowAny: boolean;
  readonly #insecure: boolean;

  constructor(config: Pick<AppConfig, 'apiUrl' | 'allowedHosts' | 'allowInsecureApis'>) {
    this.defaultUrl = normalizeApiUrl(config.apiUrl);
    this.#insecure = config.allowInsecureApis;
    this.#allowAny = config.allowedHosts.includes(ANY_HOST);
    const hosts = config.allowedHosts.filter((h) => h !== ANY_HOST);
    // Secure default: when nothing is listed, only the configured API's own host is allowed.
    this.#allowedHosts = new Set(
      hosts.length > 0 ? hosts : [new URL(this.defaultUrl).hostname.toLowerCase()],
    );
  }

  /** Normalises a caller-supplied API base URL, or throws ApiNotAllowedError. */
  validate(raw: string): string {
    let url: URL;
    try {
      url = new URL(raw.trim());
    } catch {
      throw new ApiNotAllowedError('Invalid mPG API URL');
    }
    const secure = url.protocol === 'https:' || (this.#insecure && url.protocol === 'http:');
    if (!secure) throw new ApiNotAllowedError('The mPG API URL must use https');
    if (url.username || url.password || url.search || url.hash) {
      throw new ApiNotAllowedError('The mPG API URL must not contain credentials, query or fragment');
    }
    if (!(this.#insecure || isPublicHostname(url.hostname))) {
      throw new ApiNotAllowedError('The mPG API URL must be a public hostname');
    }
    if (!(this.#allowAny || this.#allowedHosts.has(url.hostname.toLowerCase()))) {
      throw new ApiNotAllowedError('This mPG API is not allowed on this server');
    }
    return normalizeApiUrl(url.toString());
  }

  /** The API for a request: the caller's choice if given (and allowed), else the default. */
  resolve(requested: string | null | undefined): string {
    const raw = requested?.trim();
    return raw ? this.validate(raw) : this.defaultUrl;
  }
}

function isPublicHostname(host: string): boolean {
  const h = host.toLowerCase();
  if (!h.includes('.') || h === 'localhost' || h.startsWith('[') || IPV4.test(h)) return false;
  return !PRIVATE_SUFFIXES.some((suffix) => h.endsWith(suffix));
}
