/** A pairing token: the user id and the one-time secret from the mPG app's QR code or CAS connect link. */
export interface PairingToken {
  userId: string;
  n: string;
}

/**
 * Parses what the mPG app's QR code (or the `mobilepg://connect` link after the CAS sign-in) carries:
 * `mojapg://?n=<user_id>,<n>` or `mobilepg://connect?tid=...&n=<user_id>,<n>`. Returns undefined for anything else.
 */
export function parsePairingLink(raw: string): PairingToken | undefined {
  const text = raw.trim();
  const at = text.indexOf('?');
  if (at < 0) return undefined;
  const scheme = text.slice(0, at).toLowerCase();
  if (!scheme.startsWith('mojapg://') && !scheme.startsWith('mobilepg://')) return undefined;
  const query = text.slice(at + 1).split('#')[0] ?? '';
  for (const part of query.split('&')) {
    const eq = part.indexOf('=');
    if (eq < 0 || part.slice(0, eq) !== 'n') continue;
    let value: string;
    try {
      value = decodeURIComponent(part.slice(eq + 1));
    } catch {
      return undefined;
    }
    const comma = value.indexOf(',');
    if (comma <= 0 || comma === value.length - 1) return undefined;
    const userId = value.slice(0, comma);
    const n = value.slice(comma + 1);
    if (!/^\d+$/.test(userId) || !/^[A-Za-z0-9+/=_-]+$/.test(n)) return undefined;
    return { userId, n };
  }
  return undefined;
}

/** The URL of the mPG app's CAS connect page for a pairing session id (40 random characters). */
export const connectUrl = (apiUrl: string, tid: string): string =>
  `${apiUrl.replace(/\/+$/, '')}/connect/app-connect?tid=${encodeURIComponent(tid)}`;
