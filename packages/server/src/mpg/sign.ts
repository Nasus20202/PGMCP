import { APP_SECRET } from '@pg-mcp/shared';

/** A request parameter: a string, a number or a boolean, as the mPG app sends it. */
export type ParamValue = string | number | boolean;

/**
 * The signature the mPG app puts in every request body: SHA-256 of the values of the other parameters, sorted by
 * key and concatenated with no separator, followed by the app's constant. The constant ships in the app, so this
 * is an integrity check, not a secret.
 */
export async function sign(params: Record<string, ParamValue>, secret = APP_SECRET): Promise<string> {
  const joined = Object.keys(params)
    .sort()
    .map((key) => String(params[key]))
    .join('');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(joined + secret));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** The JSON body of a request: the parameters plus their `hash`. */
export async function signedBody(
  params: Record<string, ParamValue>,
  secret = APP_SECRET,
): Promise<Record<string, ParamValue>> {
  return { ...params, hash: await sign(params, secret) };
}
