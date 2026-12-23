/** The long-lived credential a pairing produces: the client id and secret the mPG API issued for this device. */
export interface ClientCredential {
  clientId: string;
  clientSecret: string;
}

const PREFIX = 'pgc1.';

/** Encodes a client credential into the opaque string a user pastes into their agent's config. */
export function encodeCredential({ clientId, clientSecret }: ClientCredential): string {
  const json = JSON.stringify({ clientId, clientSecret });
  const bytes = new TextEncoder().encode(json);
  return (
    PREFIX +
    btoa(String.fromCharCode(...bytes))
      .replaceAll('+', '-')
      .replaceAll('/', '_')
      .replace(/=+$/, '')
  );
}

/** Decodes a credential produced by {@link encodeCredential}; undefined for anything else. */
export function decodeCredential(text: string): ClientCredential | undefined {
  if (!text.startsWith(PREFIX)) return undefined;
  try {
    const binary = atob(text.slice(PREFIX.length).replaceAll('-', '+').replaceAll('_', '/'));
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Partial<ClientCredential>;
    if (typeof parsed.clientId !== 'string' || parsed.clientId === '') return undefined;
    if (typeof parsed.clientSecret !== 'string' || parsed.clientSecret === '') return undefined;
    return { clientId: parsed.clientId, clientSecret: parsed.clientSecret };
  } catch {
    return undefined;
  }
}

/** True for strings that look like a credential, so they are never mistaken for a sealed OAuth token. */
export const isCredential = (text: string): boolean => text.startsWith(PREFIX);
