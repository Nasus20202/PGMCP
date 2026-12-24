import {
  type AppEnv,
  ConsentRejection,
  oauthRoutes as sharedOAuthRoutes,
  type TokenResponse,
} from '@mcp-commons/worker';
import { decodeCredential } from '@pg-mcp/shared';
import type { Hono } from 'hono';
import * as z from 'zod/v4';

import type { ApiPolicy } from '../api-policy.ts';
import { ApiNotAllowedError } from '../api-policy.ts';
import type { Logger } from '../logger.ts';
import { checkCredential, login } from '../mpg/client.ts';
import { MpgError, MpgTransportError } from '../mpg/errors.ts';
import type { Sealer } from '../oauth/sealer.ts';
import { codeSeal, type Device, Lifetime, refreshSeal, SealKind } from '../oauth/types.ts';

export { CONSENT_PATH, OAUTH_PATHS } from '@mcp-commons/worker';

const consentFields = z.object({
  apiUrl: z.string().min(1),
  credential: z.string().min(1),
});

/**
 * A minimal, stateless OAuth 2.1 authorization server for MCP clients that cannot send a static header
 * (e.g. ChatGPT). The "login" is pasting an mPG credential; everything issued is a sealed blob that carries it,
 * so nothing is stored. See `oauth/sealer.ts`.
 */
export function oauthRoutes(deps: {
  sealer: Sealer;
  policy: ApiPolicy;
  fetch: typeof fetch;
  logger: Logger;
}): Hono<AppEnv> {
  const { sealer, policy, logger } = deps;

  /** Mints the mPG access token for the device, then seals it into our access token and the device into refresh. */
  async function issueTokens(device: Device, oauthClientId: string): Promise<TokenResponse> {
    const mpgAccessToken = await login(
      device.apiUrl,
      {
        clientId: device.mpgClientId,
        clientSecret: device.mpgClientSecret,
      },
      deps.fetch,
    );
    return {
      access_token: await sealer.seal(SealKind.Access, { ...device, mpgAccessToken }, Lifetime.Access),
      token_type: 'Bearer',
      expires_in: Lifetime.Access,
      refresh_token: await sealer.seal(SealKind.Refresh, { ...device, oauthClientId }, Lifetime.Refresh),
    };
  }

  return sharedOAuthRoutes<Device, z.output<typeof consentFields>>({
    sealer,
    logger,
    requestContext: () => ({ defaultApiUrl: policy.defaultUrl }),
    consentFields,
    async verifyConsent({ apiUrl: requestedApi, credential: rawCredential }) {
      // Set once the API passes the policy, so a rejection by mPG is logged with the API it came from.
      let apiUrl: string | undefined;
      try {
        apiUrl = policy.validate(requestedApi);
        const credential = decodeCredential(rawCredential.trim());
        if (!credential) throw new ConsentRejection('invalid_credential', 'That is not an mPG credential.');
        await checkCredential(apiUrl, credential, deps.fetch);
        return {
          grant: {
            mpgClientId: credential.clientId,
            mpgClientSecret: credential.clientSecret,
            apiUrl,
          },
          logFields: { api: apiUrl },
        };
      } catch (error) {
        if (error instanceof ConsentRejection) throw error;
        const rejection = consentRejection(error);
        // The policy, the decoder and the client throw only the errors consentRejection knows.
        /* v8 ignore if */
        if (!rejection) throw error;
        throw new ConsentRejection(rejection.reason, rejection.message, apiUrl ? { api: apiUrl } : undefined);
      }
    },
    codeSeal,
    refreshSeal,
    buildCode: (grant, request) =>
      ({
        ...grant,
        oauthClientId: request.client_id,
        redirectUri: request.redirect_uri,
        challenge: request.code_challenge,
      }) satisfies z.input<typeof codeSeal>,
    clientIdOf: (decoded) => (decoded as { oauthClientId: string }).oauthClientId,
    grantFromCode(decoded) {
      const grant = decoded as z.output<typeof codeSeal>;
      return {
        mpgClientId: grant.mpgClientId,
        mpgClientSecret: grant.mpgClientSecret,
        apiUrl: grant.apiUrl,
      };
    },
    grantFromRefresh(decoded) {
      const grant = decoded as z.output<typeof refreshSeal>;
      return {
        mpgClientId: grant.mpgClientId,
        mpgClientSecret: grant.mpgClientSecret,
        apiUrl: grant.apiUrl,
      };
    },
    issueTokens,
  });
}

function consentRejection(error: unknown): { reason: string; message: string } | undefined {
  if (error instanceof ApiNotAllowedError) return { reason: 'api_not_allowed', message: error.message };
  if (error instanceof MpgError)
    return { reason: 'mpg_error', message: 'mPG rejected this credential. Check it and the API.' };
  // Nothing else is thrown there.
  return error instanceof MpgTransportError
    ? { reason: 'mpg_unreachable', message: 'Could not reach the mPG API.' }
    : /* v8 ignore next */ undefined;
}
