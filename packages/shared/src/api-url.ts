/** The base URL with a single trailing slash, so endpoints are joined with a plain concatenation. */
export function normalizeApiUrl(raw: string): string {
  return `${raw.trim().replace(/\/+$/, '')}/`;
}
