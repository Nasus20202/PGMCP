import { approveAuthorization as approve, authorizationUrl } from '@mcp-commons/e2e';

import { ALICE_CREDENTIAL } from '../mock/data.ts';

export { authorizationUrl };

/** Plays the user: opens the authorization URL, pastes the mPG credential on the consent page and allows access. */
export const approveAuthorization = (authorizeUrl: string): Promise<void> =>
  approve(authorizeUrl, { fieldLabel: 'Credential', credential: ALICE_CREDENTIAL });
