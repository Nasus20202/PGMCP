import { Sealer as SharedSealer } from '@mcp-commons/worker';

/** Every sealed value carries this prefix, so a raw mPG credential is never mistaken for one of ours. */
const PREFIX = 'pg1.';

/**
 * Seals client ids, codes and tokens with the shared AES-GCM sealer, under mPG's own prefix.
 * Subclasses the shared Sealer so call sites keep `new Sealer(secret)` and satisfy `OAuthAdapter['sealer']`.
 */
export class Sealer extends SharedSealer {
  constructor(secret: string, now: () => number = Date.now) {
    super({ prefix: PREFIX, secret, now });
  }

  /** True for strings that look like ours, so raw mPG credentials are never mistaken for them. */
  static isSealed(value: string): boolean {
    return value.startsWith(PREFIX);
  }
}
