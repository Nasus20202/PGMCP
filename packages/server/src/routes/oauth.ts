import type { AuthorizeContextResponse, AuthorizeSubmitResponse } from '@pg-mcp/shared';
import { decodeCredential } from '@pg-mcp/shared';
import type { Context } from 'hono';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import * as z from 'zod/v4';

import type { ApiPolicy } from '../api-policy.ts';
import { ApiNotAllowedError } from '../api-policy.ts';
import { limitBody } from '../http/body-limit.ts';
import type { AppEnv } from '../http/context.ts';
import { jsonError } from '../http/errors.ts';
import type { Logger } from '../logger.ts';
import { checkCredential, login } from '../mpg/client.ts';
import { MpgError, MpgTransportError } from '../mpg/errors.ts';
import { pkceChallenge, timingSafeEqualText } from '../oauth/encoding.ts';
import type { Sealer } from '../oauth/sealer.ts';
import { clientSeal, codeSeal, type Device, Lifetime, refreshSeal, SealKind } from '../oauth/types.ts';

export const OAUTH_PATHS = {
  authorize: '/oauth/authorize',
  request: '/oauth/request',
  token: '/oauth/token',
  register: '/oauth/register',
  resourceMetadata: '/.well-known/oauth-protected-resource',
  serverMetadata: '/.well-known/oauth-authorization-server',
} as const;

const MAX_REDIRECT_URIS = 10;
/** Registration, consent and token requests are small forms or JSON; anything bigger is refused unread. */
const MAX_BODY_BYTES = 16 * 1024;
/** Where the consent screen lives: a page of the setup app, which the OAuth endpoints below feed. */
export const CONSENT_PATH = '/connect';

/** Redirect targets must be https, or plain http on the loopback interface (native and desktop clients). */
function isValidRedirectUri(raw: string): boolean {
  try {
    const url = new URL(raw);
    if (url.hash) return false;
    return url.protocol === 'https:' || (url.protocol === 'http:' && isLoopback(url.hostname));
  } catch {
    return false;
  }
}

const isLoopback = (host: string) => host === 'localhost' || host === '127.0.0.1' || host === '[::1]';

const registrationRequest = z.object({
  redirect_uris: z.array(z.string().refine(isValidRedirectUri)).min(1).max(MAX_REDIRECT_URIS),
  client_name: z.string().max(200).optional(),
});

const authorizeRequest = z.object({
  response_type: z.literal('code'),
  client_id: z.string().min(1),
  redirect_uri: z.string().min(1),
  code_challenge: z.string().regex(/^[\w-]{43,128}$/),
  code_challenge_method: z.literal('S256'),
  state: z.string().max(2048).optional(),
});
type AuthorizeRequest = z.output<typeof authorizeRequest>;

/** The consent form: the API base URL and the mPG credential the user pasted. */
const consentSubmission = authorizeRequest.extend({
  apiUrl: z.string().min(1),
  credential: z.string().min(1),
});

const tokenRequest = z.discriminatedUnion('grant_type', [
  z.object({
    grant_type: z.literal('authorization_code'),
    code: z.string().min(1),
    redirect_uri: z.string().min(1),
    code_verifier: z.string().regex(/^[\w.~-]{43,128}$/),
    client_id: z.string().optional(),
  }),
  z.object({
    grant_type: z.literal('refresh_token'),
    refresh_token: z.string().min(1),
    client_id: z.string().optional(),
  }),
]);

/** An RFC 6749 error response. */
class GrantError extends Error {
  override name = 'GrantError';
  readonly code: string;
  readonly status: 400 | 401;

  constructor(code: string, description: string, status: 400 | 401 = 400) {
    super(description);
    this.code = code;
    this.status = status;
  }
}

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
  const origin = (url: string) => new URL(url).origin;

  const openClient = async (clientId: string) => sealer.open(SealKind.Client, clientId, clientSeal);

  /** Checks the client and redirect URI of an authorization request; those errors must never redirect. */
  async function validateRequest(request: AuthorizeRequest): Promise<string> {
    const client = await openClient(request.client_id);
    if (!client) throw new GrantError('invalid_client', 'Unknown client. Remove and re-add the connector.');
    if (!client.redirectUris.includes(request.redirect_uri))
      throw new GrantError('invalid_request', 'The redirect address is not registered for this client.');
    return new URL(request.redirect_uri).host;
  }

  /** Mints the mPG access token for the device, then seals it into our access token and the device into refresh. */
  async function issueTokens(device: Device, oauthClientId: string) {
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

  /** Answers a GrantError as a 400 JSON error; anything else is rethrown. */
  function grantFailure(c: Context<AppEnv>, error: unknown): Response {
    // validateRequest only throws GrantError.
    /* v8 ignore if */
    if (!(error instanceof GrantError)) throw error;
    return c.json(jsonError(error.message), 400);
  }

  async function redeem(body: z.output<typeof tokenRequest>) {
    if (body.grant_type === 'refresh_token') {
      const grant = await sealer.open(SealKind.Refresh, body.refresh_token, refreshSeal);
      if (!grant) throw new GrantError('invalid_grant', 'The refresh token is invalid or expired');
      if (body.client_id && body.client_id !== grant.oauthClientId)
        throw new GrantError('invalid_grant', 'The refresh token was issued to another client');
      return issueTokens(
        {
          mpgClientId: grant.mpgClientId,
          mpgClientSecret: grant.mpgClientSecret,
          apiUrl: grant.apiUrl,
        },
        grant.oauthClientId,
      );
    }

    const grant = await sealer.open(SealKind.Code, body.code, codeSeal);
    if (!grant) throw new GrantError('invalid_grant', 'The authorization code is invalid or expired');
    if (body.redirect_uri !== grant.redirectUri || (body.client_id && body.client_id !== grant.oauthClientId))
      throw new GrantError('invalid_grant', 'The code was issued for a different client or redirect');
    if (!(await timingSafeEqualText(await pkceChallenge(body.code_verifier), grant.challenge)))
      throw new GrantError('invalid_grant', 'PKCE verification failed');
    return issueTokens(
      {
        mpgClientId: grant.mpgClientId,
        mpgClientSecret: grant.mpgClientSecret,
        apiUrl: grant.apiUrl,
      },
      grant.oauthClientId,
    );
  }

  return (
    new Hono<AppEnv>()
      .use('/.well-known/*', cors())
      .use(OAUTH_PATHS.register, cors())
      .use(OAUTH_PATHS.token, cors())
      .post('/oauth/*', limitBody(MAX_BODY_BYTES))
      // Clients may append the resource's path (RFC 9728 and RFC 8414), so `…/mcp` is served too.
      .on('GET', withSuffix(OAUTH_PATHS.resourceMetadata), (c) =>
        c.json(protectedResource(origin(c.req.url))),
      )
      .on('GET', withSuffix(OAUTH_PATHS.serverMetadata), (c) => c.json(serverMetadata(origin(c.req.url))))
      .post(OAUTH_PATHS.register, async (c) => {
        const parsed = registrationRequest.safeParse(await c.req.json().catch(() => undefined));
        if (!parsed.success) {
          logger.warn('oauth register rejected: invalid redirect_uris', { ...c.get('client') });
          return c.json(
            {
              error: 'invalid_redirect_uri',
              error_description: 'redirect_uris must be https (or loopback http) URLs',
            },
            400,
          );
        }
        const clientId = await sealer.seal(SealKind.Client, { redirectUris: parsed.data.redirect_uris });
        logger.info('oauth client registered', { ...c.get('client') });
        return c.json(
          {
            client_id: clientId,
            client_name: parsed.data.client_name,
            redirect_uris: parsed.data.redirect_uris,
            grant_types: ['authorization_code', 'refresh_token'],
            response_types: ['code'],
            token_endpoint_auth_method: 'none',
          },
          201,
          { 'Cache-Control': 'no-store' },
        );
      })
      // Clients send the user here; the consent screen itself is the setup app's /connect page.
      .get(OAUTH_PATHS.authorize, (c) => {
        c.header('Cache-Control', 'no-store');
        c.header('Referrer-Policy', 'no-referrer');
        return c.redirect(`${CONSENT_PATH}${new URL(c.req.url).search}`, 302);
      })
      // What the consent screen needs to show: who is asking, and the default API. Also where a bad request is caught.
      .get(OAUTH_PATHS.request, async (c) => {
        c.header('Cache-Control', 'no-store');
        const parsed = authorizeRequest.safeParse(c.req.query());
        if (!parsed.success) return c.json(jsonError('Invalid authorization request.'), 400);
        try {
          const redirectHost = await validateRequest(parsed.data);
          const body: AuthorizeContextResponse = { redirectHost, defaultApiUrl: policy.defaultUrl };
          return c.json(body);
        } catch (error) {
          return grantFailure(c, error);
        }
      })
      .post(OAUTH_PATHS.authorize, async (c) => {
        c.header('Cache-Control', 'no-store');
        const form = Object.fromEntries(
          Object.entries(await c.req.parseBody()).filter(([, v]) => typeof v === 'string'),
        );
        const parsed = consentSubmission.safeParse(form);
        if (!parsed.success) return c.json(jsonError('Invalid authorization request.'), 400);
        const { apiUrl: requestedApi, credential: rawCredential, ...request } = parsed.data;

        let redirectHost: string;
        try {
          redirectHost = await validateRequest(request);
        } catch (error) {
          return grantFailure(c, error);
        }

        // Set once the API passes the policy, so a rejection by mPG is logged with the API it came from.
        let apiUrl: string | undefined;
        try {
          apiUrl = policy.validate(requestedApi);
          const credential = decodeCredential(rawCredential.trim());
          if (!credential) throw new ConsentRejection('invalid_credential', 'That is not an mPG credential.');
          await checkCredential(apiUrl, credential, deps.fetch);
          const code = await sealer.seal(
            SealKind.Code,
            {
              mpgClientId: credential.clientId,
              mpgClientSecret: credential.clientSecret,
              apiUrl,
              oauthClientId: request.client_id,
              redirectUri: request.redirect_uri,
              challenge: request.code_challenge,
            } satisfies z.input<typeof codeSeal>,
            Lifetime.Code,
          );
          logger.info('oauth code issued', { ...c.get('client'), redirectHost, api: apiUrl });
          const target = new URL(request.redirect_uri);
          target.searchParams.set('code', code);
          if (request.state !== undefined) target.searchParams.set('state', request.state);
          const body: AuthorizeSubmitResponse = { redirectUrl: target.toString() };
          return c.json(body);
        } catch (error) {
          const rejection = consentRejection(error);
          // The policy, the decoder and the client throw only the errors consentRejection knows.
          /* v8 ignore if */
          if (!rejection) throw error;
          logger.warn(`oauth consent rejected: ${rejection.reason}`, {
            ...c.get('client'),
            redirectHost,
            api: apiUrl,
          });
          return c.json(jsonError(rejection.message), 400);
        }
      })
      .post(OAUTH_PATHS.token, async (c) => {
        c.header('Cache-Control', 'no-store');
        try {
          const body = tokenRequest.safeParse(await c.req.parseBody());
          if (!body.success)
            throw new GrantError('invalid_request', 'Missing or invalid parameters for this grant type');
          const tokens = await redeem(body.data);
          logger.info(`oauth token issued (${body.data.grant_type})`, { ...c.get('client') });
          return c.json(tokens);
        } catch (error) {
          // redeem only throws GrantError.
          /* v8 ignore if */
          if (!(error instanceof GrantError)) throw error;
          logger.warn(`oauth token rejected: ${error.code}`, { ...c.get('client'), reason: error.message });
          return c.json({ error: error.code, error_description: error.message }, error.status);
        }
      })
  );
}

const withSuffix = (path: string) => [path, `${path}/*`];

/** A rejected consent submission: the reason logged and the message shown to the user. */
class ConsentRejection extends Error {
  override name = 'ConsentRejection';
  readonly reason: string;

  constructor(reason: string, message: string) {
    super(message);
    this.reason = reason;
  }
}

function consentRejection(error: unknown): { reason: string; message: string } | undefined {
  if (error instanceof ApiNotAllowedError) return { reason: 'api_not_allowed', message: error.message };
  if (error instanceof ConsentRejection) return { reason: error.reason, message: error.message };
  if (error instanceof MpgError)
    return { reason: 'mpg_error', message: 'mPG rejected this credential. Check it and the API.' };
  // Nothing else is thrown there.
  return error instanceof MpgTransportError
    ? { reason: 'mpg_unreachable', message: 'Could not reach the mPG API.' }
    : /* v8 ignore next */ undefined;
}

const protectedResource = (base: string) => ({
  resource: `${base}/mcp`,
  authorization_servers: [base],
  bearer_methods_supported: ['header'],
});

const serverMetadata = (base: string) => ({
  issuer: base,
  authorization_endpoint: `${base}${OAUTH_PATHS.authorize}`,
  token_endpoint: `${base}${OAUTH_PATHS.token}`,
  registration_endpoint: `${base}${OAUTH_PATHS.register}`,
  response_types_supported: ['code'],
  grant_types_supported: ['authorization_code', 'refresh_token'],
  code_challenge_methods_supported: ['S256'],
  token_endpoint_auth_methods_supported: ['none'],
});
