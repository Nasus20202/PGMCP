// State shared by the page's steps.

export interface Session {
  /** The mPG credential (client id and secret, encoded) a pairing produced; kept in memory only. */
  credential: string;
  /** The mPG API base URL the user wants to use; starts as the server's default. */
  apiUrl: string;
  /** The server's default API URL (PG_API_URL), used to decide whether an API header is needed. */
  defaultApiUrl: string;
  /** Whether the server offers OAuth sign-in. */
  oauth: boolean;
}
