/** Header that selects the mPG API base URL per request (for a test or a mirror). */
export const API_URL_HEADER = 'X-PG-API-URL';

/** Alternative to `Authorization: Bearer <token>` for clients that cannot set that header. */
export const TOKEN_HEADER = 'X-PG-Token';

/** Default mPG API base URL (the backend of the mPG mobile app). */
export const DEFAULT_API_URL = 'https://mobile.pg.edu.pl/api/';

/** The public constant the mPG app appends to the concatenated parameters before hashing them. */
export const APP_SECRET = 'd6df90ac72c37f197f731601ee68090be46c279d8cefb795c4dad47919d59ff4';

/** The MCP endpoint. */
export const MCP_PATH = '/mcp';

/** The mPG app's deep-link scheme, used by the pairing QR and the CAS connect page. */
export const PAIRING_SCHEME = 'mojapg';

/** The CAS/OAuth client the mPG app uses; the connect page is the browser sign-in. */
export const CONNECT_PATH = '/api/connect/app-connect';
