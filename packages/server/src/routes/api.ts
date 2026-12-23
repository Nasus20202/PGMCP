import type { ConfigResponse, PairResponse, ToolInfo, ToolsResponse } from '@pg-mcp/shared';
import { decodeCredential, encodeCredential, parsePairingLink } from '@pg-mcp/shared';
import { Hono } from 'hono';
import * as z from 'zod/v4';

import type { ApiPolicy } from '../api-policy.ts';
import { limitBody } from '../http/body-limit.ts';
import type { AppEnv } from '../http/context.ts';
import { jsonError } from '../http/errors.ts';
import type { Logger } from '../logger.ts';
import { checkCredential, pairDevice } from '../mpg/client.ts';
import { MpgError, MpgTransportError } from '../mpg/errors.ts';
import { toolCatalog } from '../tools/catalog.ts';

const MAX_PAIR_BODY_BYTES = 4096;
const CACHE_SECONDS = 300;

const pairRequest = z.object({
  link: z.string().min(1).max(2000),
  device: z.string().min(1).max(100).default('pg-mcp'),
});

const checkRequest = z.object({ credential: z.string().min(1).max(1000) });

/** The JSON API behind the setup page. */
export function apiRoutes(deps: {
  policy: ApiPolicy;
  fetch: typeof fetch;
  logger: Logger;
  oauth: boolean;
}): Hono<AppEnv> {
  const { policy, logger } = deps;
  // Built on first use: converting every tool schema costs CPU that /mcp requests never need.
  let catalog: ToolInfo[] | undefined;

  return new Hono<AppEnv>()
    .get('/api/config', (c) => {
      c.header('Cache-Control', `public, max-age=${CACHE_SECONDS}`);
      return c.json<ConfigResponse>({ apiUrl: policy.defaultUrl, oauth: deps.oauth });
    })
    .get('/api/tools', (c) => {
      c.header('Cache-Control', `public, max-age=${CACHE_SECONDS}`);
      return c.json<ToolsResponse>({ tools: (catalog ??= toolCatalog()) });
    })
    .post('/api/pair', limitBody(MAX_PAIR_BODY_BYTES), async (c) => {
      // Trades the mPG app's pairing link (QR code or CAS connect page) for a client id and secret, like the
      // app's "Połącz z Moja PG". The one-time `n` value is neither stored nor logged.
      const body = pairRequest.parse(await c.req.json().catch(() => undefined));
      const pairing = parsePairingLink(body.link);
      if (!pairing) return c.json(jsonError('That is not an mPG pairing link (mojapg://?n=…).'), 400);
      const apiUrl = policy.resolve(c.req.header('X-PG-API-URL'));
      try {
        const credential = await pairDevice(apiUrl, { ...pairing, device: body.device }, deps.fetch);
        logger.info('device paired', { ...c.get('client'), api: apiUrl });
        c.header('Cache-Control', 'no-store');
        return c.json<PairResponse>({ credential: encodeCredential(credential) });
      } catch (error) {
        if (!(error instanceof MpgError || error instanceof MpgTransportError)) throw error;
        logger.warn('pairing failed', { ...c.get('client'), api: apiUrl, error: error.message });
        return c.json(
          jsonError('mPG rejected the pairing link. It may have expired; generate a new QR code.'),
          400,
        );
      }
    })
    .post('/api/check', limitBody(MAX_PAIR_BODY_BYTES), async (c) => {
      // Checks that a pasted credential still works, so the setup page can say so before the user copies it.
      const body = checkRequest.parse(await c.req.json().catch(() => undefined));
      const credential = decodeCredential(body.credential);
      if (!credential) return c.json(jsonError('That is not an mPG credential.'), 400);
      const apiUrl = policy.resolve(c.req.header('X-PG-API-URL'));
      try {
        await checkCredential(apiUrl, credential, deps.fetch);
        c.header('Cache-Control', 'no-store');
        return c.json({ ok: true });
      } catch (error) {
        if (!(error instanceof MpgError || error instanceof MpgTransportError)) throw error;
        logger.warn('credential check failed', { ...c.get('client'), api: apiUrl, error: error.message });
        return c.json(jsonError('The credential was rejected. Pair the device again.'), 400);
      }
    });
}
