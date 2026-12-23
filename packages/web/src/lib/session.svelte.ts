import { fetchConfig } from './api';
import type { Session } from './types/session';

export const session: Session = $state({
  credential: '',
  apiUrl: '',
  defaultApiUrl: '',
  oauth: false,
});

/** Fetch the server's default API URL and use it unless the user already picked one. */
export async function loadDefaultApi(): Promise<void> {
  const { apiUrl, oauth } = await fetchConfig();
  session.oauth = oauth;
  session.defaultApiUrl = apiUrl;
  if (!session.apiUrl) session.apiUrl = apiUrl;
}
