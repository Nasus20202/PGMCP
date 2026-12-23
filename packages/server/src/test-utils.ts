import type { AppConfig } from './config.ts';

/** A request the fake mPG API received. */
export interface RecordedCall {
  method: string;
  url: URL;
  headers: Headers;
  /** The parsed JSON body, the raw text of any other body, or undefined without one. */
  body: unknown;
}

/** Returns the JSON body to answer with, or a ready Response. */
type Responder = (call: RecordedCall) => unknown;

/** A stand-in for the mPG API. `respond` maps a call to a JSON body (or a ready Response). */
export function fakeApi(respond: Responder): { fetch: typeof fetch; calls: RecordedCall[] } {
  const calls: RecordedCall[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const request = new Request(input, init);
    const raw = await request.text();
    let body: unknown = raw === '' ? undefined : raw;
    if (request.headers.get('Content-Type')?.includes('json')) body = JSON.parse(raw) as unknown;
    const call: RecordedCall = {
      method: request.method,
      url: new URL(request.url),
      headers: request.headers,
      body,
    };
    calls.push(call);
    const out = respond(call);
    return out instanceof Response ? out : Response.json(out);
  };
  return { fetch: fetchImpl, calls };
}

export const TEST_API = 'https://mobile.pg.edu.pl/api/';

export const testConfig = (overrides: Partial<AppConfig> = {}): AppConfig => ({
  apiUrl: TEST_API,
  allowedHosts: [],
  allowInsecureApis: false,
  logLevel: 'error',
  ...overrides,
});

/** A credential as pairing produces it, encoded the way the setup page hands it to a user. */
export const TEST_CREDENTIAL =
  'pgc1.eyJjbGllbnRJZCI6ICJjbGllbnQtaWQiLCAiY2xpZW50U2VjcmV0IjogImNsaWVudC1zZWNyZXQifQ';
