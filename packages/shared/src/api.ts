// Request and response bodies of the HTTP API used by the web UI.

export interface ConfigResponse {
  /** The server's default mPG API base URL. */
  apiUrl: string;
  /** Whether the server offers OAuth sign-in, so clients need no header. */
  oauth: boolean;
}

export interface SchemaProperty {
  type?: string;
  description?: string;
  default?: unknown;
  enum?: unknown[];
}

/** The subset of JSON Schema the UI renders. */
export interface InputSchema {
  properties?: Record<string, SchemaProperty>;
  required?: string[];
}

export interface ToolInfo {
  name: string;
  description: string;
  /** Only reads from mPG. */
  readOnly: boolean;
  /** Removes something that cannot be brought back. */
  destructive: boolean;
  inputSchema: InputSchema;
}

export interface ToolsResponse {
  tools: ToolInfo[];
}

/** Trades a pairing token (from the QR code or the CAS sign-in) for a long-lived client credential. */
export interface PairRequest {
  link: string;
  device?: string;
}

export interface PairResponse {
  /** The credential to use as `Authorization: Bearer <credential>`; it carries the client id and secret. */
  credential: string;
}

/** What the OAuth consent screen shows for an authorization request. */
export interface AuthorizeContextResponse {
  /** Host the user will be sent back to; shown so they can see who is asking. */
  redirectHost: string;
  /** The server's default mPG API base URL, to prefill the form. */
  defaultApiUrl: string;
}

/** The answer to an accepted consent form: where to send the user, carrying the authorization code. */
export interface AuthorizeSubmitResponse {
  redirectUrl: string;
}

export interface ErrorResponse {
  error: string;
}
