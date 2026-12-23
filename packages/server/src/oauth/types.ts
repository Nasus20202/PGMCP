import * as z from 'zod/v4';

export { clientSeal, Lifetime, SealKind } from '@mcp-commons/worker';

/** The paired mPG device every grant carries forward: its client id, secret and API. */
const device = z.object({
  mpgClientId: z.string().min(1),
  mpgClientSecret: z.string().min(1),
  apiUrl: z.string().min(1),
});

export type Device = z.output<typeof device>;

export const codeSeal = device.extend({
  oauthClientId: z.string(),
  redirectUri: z.string(),
  challenge: z.string(),
});

/** The access token carries the mPG access token minted for the device, so a call needs no login. */
export const accessSeal = device.extend({ mpgAccessToken: z.string().min(1) });

/** The refresh token carries the device only: redeeming it mints a fresh mPG access token. */
export const refreshSeal = device.extend({ oauthClientId: z.string() });
