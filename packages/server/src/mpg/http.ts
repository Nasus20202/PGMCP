import { MpgTransportError } from './errors.ts';

/**
 * Cloudflare's answer when it could not open a connection to the API. The request never reached mPG, so sending
 * it again cannot do anything twice.
 */
const CONNECTION_TIMED_OUT = 522;

/**
 * Sends one request with `doFetch`, turning a network failure into a transport error, and trying once more when
 * Cloudflare could not connect. `doFetch` is called as a plain function: Workers rejects the global fetch invoked
 * with any other `this`. Redirects are never followed, so the credential cannot be forwarded to another host.
 */
export async function send(
  doFetch: typeof fetch,
  url: string | URL,
  init: RequestInit = {},
): Promise<Response> {
  let response: Response;
  try {
    const request = { ...init, redirect: 'manual' } as const;
    response = await doFetch(url, request);
    if (response.status === CONNECTION_TIMED_OUT) {
      await response.body?.cancel();
      response = await doFetch(url, request);
    }
  } catch (cause) {
    throw new MpgTransportError('Could not reach the mPG API', { cause });
  }
  if (response.status >= 300 && response.status < 400) {
    await response.body?.cancel();
    throw new MpgTransportError(`The mPG API redirected (HTTP ${response.status})`);
  }
  return response;
}

/** Reads a body as text, refusing more than `maxBytes` (Content-Length may be absent or wrong). */
export async function readText(response: Response, maxBytes: number): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let text = '';
  let total = 0;
  for (;;) {
    const result = (await reader.read()) as ReadableStreamReadResult<Uint8Array>;
    if (result.done) break;
    total += result.value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new MpgTransportError('The mPG API sent more than this server reads at once');
    }
    text += decoder.decode(result.value, { stream: true });
  }
  return text + decoder.decode();
}

/** Parses a JSON body, or throws a transport error. */
export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (cause) {
    throw new MpgTransportError('The mPG API returned a response that is not JSON', { cause });
  }
}
