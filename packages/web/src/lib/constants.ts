/** Characters shown instead of the credential while it is hidden. */
export const MASK = '•'.repeat(24);

export const CREDENTIAL_PLACEHOLDER = '<your credential>';

/** URL of the MCP endpoint of this deployment. */
export const mcpEndpoint = (): string => `${location.origin}/mcp`;

/** The setup guide written for AI agents, served by this deployment. */
export const llmsTxtUrl = (): string => `${location.origin}/llms.txt`;

/** Where the source lives, linked from the page footer. */
export const REPO_URL = 'https://github.com/Nasus20202/PGMCP';

/** The mPG app's deep-link scheme, used by the pairing QR and the CAS connect page. */
export const PAIRING_SCHEME = 'mojapg';

/** The CAS connect page of the mPG API, where the user signs in to pair a device. */
export const casConnectUrl = (apiUrl: string, tid: string): string =>
  `${apiUrl.replace(/\/+$/, '')}/connect/app-connect?tid=${encodeURIComponent(tid)}`;
