/** Moja PG is at Gdańsk University of Technology, so every wall-clock time it shows is Warsaw time. */
const WARSAW = 'Europe/Warsaw';

const partsFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: WARSAW,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

interface WarsawParts {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
  second: string;
  /** UTC offset of Warsaw at that instant, in minutes (60 in winter, 120 in summer). */
  offset: number;
}

/** The wall-clock parts of `date` in Warsaw, and the offset that turns them back into an instant. */
function warsawParts(date: Date): WarsawParts {
  const parts = Object.fromEntries(partsFormat.formatToParts(date).map((p) => [p.type, p.value]));
  const local = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  );
  return {
    year: parts.year ?? '',
    month: parts.month ?? '',
    day: parts.day ?? '',
    hour: parts.hour ?? '',
    minute: parts.minute ?? '',
    second: parts.second ?? '',
    offset: Math.round((local - date.getTime()) / 60_000),
  };
}

const two = (n: number) => String(n).padStart(2, '0');

/** `unixSeconds` as an ISO 8601 instant in Warsaw time with its offset, e.g. `2026-12-14T09:00:00+01:00`. */
export function warsawIso(unixSeconds: number): string {
  const p = warsawParts(new Date(unixSeconds * 1000));
  const abs = Math.abs(p.offset);
  const sign = p.offset < 0 ? '-' : '+';
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}${sign}${two(Math.floor(abs / 60))}:${two(abs % 60)}`;
}

/**
 * A naive `YYYY-MM-DD HH:MM:SS` mPG string, read as Warsaw wall-clock time, as an ISO instant with its offset.
 * Anything that is not such a string is returned unchanged.
 */
export function warsawIsoFromNaive(text: string): string {
  const asUtc = Date.parse(`${text.replace(' ', 'T')}Z`) / 1000;
  if (!Number.isFinite(asUtc)) return text;
  // The offset at the guessed instant may be the other side of a DST change, so settle it once more.
  let instant = asUtc - warsawParts(new Date(asUtc * 1000)).offset * 60;
  const settled = asUtc - warsawParts(new Date(instant * 1000)).offset * 60;
  if (settled !== instant) instant = settled;
  return warsawIso(instant);
}
