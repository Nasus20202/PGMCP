import { API_URL_HEADER, type ClientCredential, decodeCredential, TOKEN_HEADER } from '@pg-mcp/shared';

import type { ApiPolicy } from '../api-policy.ts';
import type { Caller } from '../mcp.ts';
import { Sealer } from '../oauth/sealer.ts';
import { accessSeal, SealKind } from '../oauth/types.ts';
import { HttpError } from './errors.ts';

const BEARER = /^bearer\s+(.+)$/i;

/** Extracts the credential from `Authorization: Bearer …`, falling back to `X-PG-Token`. */
export function tokenFrom(headers: Headers): string {
  const bearer = BEARER.exec(headers.get('Authorization') ?? '')?.[1];
  return (bearer ?? headers.get(TOKEN_HEADER) ?? '').trim();
}

export interface AuthOptions {
  policy: ApiPolicy;
  /** Present when OAuth is enabled: lets callers present an access token instead of a raw credential. */
  sealer?: Sealer | undefined;
  /** Where clients can discover how to sign in (RFC 9728); advertised on 401 when OAuth is enabled. */
  resourceMetadataUrl?: string | undefined;
}

/**
 * Resolves who is calling `/mcp` and which API they want. The credential is either a raw mPG credential
 * (`pgc1.…`, from pairing) or an OAuth access token issued by this server (API fixed inside it). Throws HttpError
 * when it is missing or unusable.
 */
export async function authenticate(headers: Headers, options: AuthOptions): Promise<Caller> {
  const { policy, sealer } = options;
  const credential = tokenFrom(headers);
  if (!credential)
    throw unauthorized(options, 'Missing mPG credential: send "Authorization: Bearer <credential>"');

  if (sealer && Sealer.isSealed(credential)) {
    const grant = await sealer.open(SealKind.Access, credential, accessSeal);
    if (!grant) throw unauthorized(options, 'The access token is invalid or expired', 'invalid_token');
    return {
      credential: { clientId: grant.mpgClientId, clientSecret: grant.mpgClientSecret },
      apiUrl: policy.validate(grant.apiUrl),
      accessToken: grant.mpgAccessToken,
    };
  }
  const decoded = decodeCredential(credential);
  if (!decoded)
    throw unauthorized(
      options,
      'That is not an mPG credential. Pair a device on the setup page, or use OAuth sign-in.',
    );
  return { credential: decoded, apiUrl: policy.resolve(headers.get(API_URL_HEADER)) };
}

/** The client id and secret of a raw credential, for the setup page's pairing endpoint and the consent form. */
export function credentialFrom(raw: string): ClientCredential | undefined {
  return decodeCredential(raw);
}

function unauthorized(options: AuthOptions, message: string, error?: string): HttpError {
  const params = [
    'realm="pg-mcp"',
    ...(options.resourceMetadataUrl ? [`resource_metadata="${options.resourceMetadataUrl}"`] : []),
    ...(error ? [`error="${error}"`] : []),
  ];
  return new HttpError(401, message, { 'WWW-Authenticate': `Bearer ${params.join(', ')}` });
}
