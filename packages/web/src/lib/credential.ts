import { parsePairingLink } from '@pg-mcp/shared';

import { pairDevice } from './api';

/**
 * Turns what the user pasted into a credential: a `pgc1.…` credential is returned as it is, while a pairing link
 * (`mojapg://?n=…` from the QR code, or `mobilepg://connect?…` from the CAS sign-in page) is traded for one.
 * `pair` is injectable for tests.
 */
export async function resolveCredential(
  text: string,
  pair: (link: string) => Promise<string> = pairDevice,
): Promise<string> {
  const trimmed = text.trim();
  if (!parsePairingLink(trimmed)) return trimmed;
  return pair(trimmed);
}

/** Whether the text is a pairing link rather than a credential. */
export const isPairingLink = (text: string): boolean => parsePairingLink(text) !== undefined;
