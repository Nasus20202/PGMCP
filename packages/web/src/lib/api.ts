import { request } from '@mcp-commons/web/lib/api.ts';
import type { ConfigResponse, PairRequest, PairResponse } from '@pg-mcp/shared';
import { API_URL_HEADER } from '@pg-mcp/shared';

export { fetchAuthorizeContext, fetchTools, submitConsent } from '@mcp-commons/web/lib/api.ts';

export const fetchConfig = () => request<ConfigResponse>('/api/config');

/** Asks the backend to trade a pairing link (QR code or CAS connect page) for a credential. */
export async function pairDevice(link: string, device?: string, apiUrl?: string): Promise<string> {
  const body: PairRequest = { link, ...(device ? { device } : {}) };
  const paired = await request<PairResponse>('/api/pair', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(apiUrl ? { [API_URL_HEADER]: apiUrl } : {}),
    },
    body: JSON.stringify(body),
  });
  return paired.credential;
}

/** Asks the backend to check that a pasted credential still works. */
export async function checkCredential(credential: string, apiUrl?: string): Promise<void> {
  await request<{ ok: boolean }>('/api/check', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(apiUrl ? { [API_URL_HEADER]: apiUrl } : {}),
    },
    body: JSON.stringify({ credential }),
  });
}
