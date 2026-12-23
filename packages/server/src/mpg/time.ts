import { isoAt, isoFromNaive } from '@mcp-commons/worker';

/** Moja PG is at Gdańsk University of Technology, so every wall-clock time it shows is Warsaw time. */
const WARSAW = 'Europe/Warsaw';

/** `unixSeconds` as an ISO 8601 instant in Warsaw time with its offset, e.g. `2026-12-14T09:00:00+01:00`. */
export const warsawIso = (unixSeconds: number): string => isoAt(unixSeconds, WARSAW);

/**
 * A naive `YYYY-MM-DD HH:MM:SS` mPG string, read as Warsaw wall-clock time, as an ISO instant with its offset.
 * Anything that is not such a string is returned unchanged.
 */
export const warsawIsoFromNaive = (text: string): string => isoFromNaive(text, WARSAW);
