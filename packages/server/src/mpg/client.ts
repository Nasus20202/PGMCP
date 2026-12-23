import type { ClientCredential } from '@pg-mcp/shared';

import { type LogFields, type Logger, silentLogger } from '../logger.ts';
import { MpgError, MpgTransportError } from './errors.ts';
import { parseJson, readText, send } from './http.ts';
import { type ParamValue, signedBody } from './sign.ts';
import type {
  CampusBuilding,
  CampusEmployee,
  CampusRoom,
  CampusRoute,
  CampusUnit,
  GradeSubject,
  GuideLinks,
  LinkOffer,
  MessageDetail,
  MessageList,
  MfaRequest,
  NewsEvent,
  NewsItem,
  NotificationSettings,
  StudyCourse,
  TimetableCourse,
  TimetableEvent,
} from './types.ts';

export const USER_AGENT = 'pg-mcp (+https://github.com/Nasus20202/PGMCP)';

const MAX_JSON_BYTES = 8 * 1024 * 1024;

export interface MpgClientOptions {
  /** Base URL of the mPG API, e.g. https://mobile.pg.edu.pl/api/. */
  baseUrl: string;
  /** The client id and secret a pairing produced. */
  credential: ClientCredential;
  fetch?: typeof fetch;
  logger?: Logger;
  /** Where access tokens are cached; the module-level cache by default, a fresh one in tests. */
  tokens?: Map<string, Promise<string>>;
  /** An access token already minted for this device (from an OAuth grant), tried before logging in. */
  accessToken?: string | undefined;
}

/** Log fields that say why a call failed. Messages only: they never carry a credential or a token. */
function failureFields(error: Error) {
  return { error: error.message, cause: error.cause instanceof Error ? error.cause.message : undefined };
}

/** A POST to one mPG API endpoint, signed with the app's hash. */
async function post<T>(
  doFetch: typeof fetch,
  baseUrl: string,
  path: string,
  params: Record<string, ParamValue>,
): Promise<T> {
  const body = await signedBody(params);
  const response = await send(doFetch, `${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': USER_AGENT },
    body: JSON.stringify(body),
  });
  const text = await readText(response, MAX_JSON_BYTES);
  if (!response.ok)
    throw new MpgError(response.status, path, `The mPG API returned HTTP ${response.status}.`);
  return parseJson(text) as T;
}

/** The message for a 500: mPG answers every failure with a generic 500, so the caller says what it means. */
const UNPAIRED =
  'The mPG API rejected the login (HTTP 500). The device may have been unpaired in Moja PG ' +
  '(Moje konto → Urządzenia mobilne); pair it again on the setup page.';

const TEMPORARY =
  'The mPG API refused the request (HTTP 500) even after logging in again. This is usually temporary: ' +
  'try again. If it keeps happening, the device may need pairing again on the setup page.';

/** Rethrows a 500 with a message that says what it means; any other status keeps its own message. */
function withMessage(error: unknown, message: string): never {
  if (error instanceof MpgError && error.status === 500) {
    throw new MpgError(error.status, error.endpoint, message);
  }
  throw error;
}

/** The two-step login the app uses: a one-time challenge, then the client id and secret for an access token. */
export async function login(
  baseUrl: string,
  credential: ClientCredential,
  doFetch: typeof fetch = fetch.bind(globalThis),
): Promise<string> {
  try {
    const first = await post<{ sess?: string; timestamp?: string }>(doFetch, baseUrl, 'auth/initlogin', {
      client_id: credential.clientId,
    });
    if (!first.sess || !first.timestamp)
      throw new MpgTransportError('mPG did not answer the login challenge');
    const second = await post<{ access_token?: string }>(doFetch, baseUrl, 'auth/login', {
      client_id: credential.clientId,
      client_secret: credential.clientSecret,
      sess: first.sess,
      timestamp: first.timestamp,
    });
    if (!second.access_token) throw new MpgTransportError('mPG did not return an access token');
    return second.access_token;
  } catch (error) {
    withMessage(error, UNPAIRED);
  }
}

/**
 * Trades a pairing token (from the mPG app's QR code or the CAS sign-in) for the client id and secret of a new
 * paired device. The `n` value is one-time, so this works once per QR code.
 */
export async function pairDevice(
  baseUrl: string,
  pairing: { userId: string; n: string; device: string },
  doFetch: typeof fetch = fetch.bind(globalThis),
): Promise<ClientCredential> {
  const first = await post<{ sess?: string; timestamp?: string }>(doFetch, baseUrl, 'auth/initpairing', {
    user_id: pairing.userId,
  });
  if (!first.sess || !first.timestamp)
    throw new MpgTransportError('mPG did not answer the pairing challenge');
  const second = await post<{ client_id?: string; client_secret?: string }>(
    doFetch,
    baseUrl,
    'auth/pairing',
    {
      user_id: pairing.userId,
      n: pairing.n,
      sess: first.sess,
      timestamp: first.timestamp,
      device: pairing.device,
    },
  );
  if (!second.client_id || !second.client_secret)
    throw new MpgTransportError('mPG did not return a client id and secret');
  return { clientId: second.client_id, clientSecret: second.client_secret };
}

/** Checks that a credential still works by logging in with it. */
export async function checkCredential(
  baseUrl: string,
  credential: ClientCredential,
  doFetch: typeof fetch = fetch.bind(globalThis),
): Promise<void> {
  await login(baseUrl, credential, doFetch);
}

/**
 * The mPG API, as one paired device. It only knows the read calls below: grades, timetable, dean's messages, MFA
 * requests, notification settings, news, events and the campus directory. Nothing here changes anything.
 * Cheap to create; create one per request.
 */
/**
 * Access tokens by device, shared across requests in this isolate. A login invalidates the device's previous token,
 * so minting one per request would make concurrent calls fail each other; the cache keeps one live token per device.
 * It holds no user data beyond the token itself and is gone when the isolate is.
 */
const tokens = new Map<string, Promise<string>>();

/** How many times a call retries after a 500, waiting a little longer each time, in case another isolate logged in. */
const RETRIES = 3;
const RETRY_DELAY_MS = 60;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class MpgClient {
  readonly #baseUrl: string;
  readonly #credential: ClientCredential;
  readonly #fetch: typeof fetch;
  readonly #log: Logger;
  readonly #tokens: Map<string, Promise<string>>;
  readonly #accessToken: string | undefined;

  constructor(options: MpgClientOptions) {
    this.#baseUrl = options.baseUrl.replace(/\/+$/, '') + '/';
    this.#credential = options.credential;
    this.#fetch = options.fetch ?? fetch;
    this.#tokens = options.tokens ?? tokens;
    this.#accessToken = options.accessToken;
    // The base URL is a validated API address (https, no credentials or query), so it is safe to log.
    this.#log = (options.logger ?? silentLogger).child({ api: this.#baseUrl });
  }

  get baseUrl(): string {
    return this.#baseUrl;
  }

  /** The access token for this device, minted once and shared; a new login invalidates the previous one. */
  #cachedToken(): Promise<string> {
    const key = `${this.#baseUrl}|${this.#credential.clientId}`;
    let token = this.#tokens.get(key);
    if (!token) {
      token = login(this.#baseUrl, this.#credential, this.#fetch);
      this.#tokens.set(key, token);
      // A failed login must not stick: the next call tries again.
      token.catch(() => {
        if (this.#tokens.get(key) === token) this.#tokens.delete(key);
      });
    }
    return token;
  }

  /**
   * Calls an endpoint that needs the access token. A 500 can mean the device's token was rotated by a login in
   * another isolate (or the device was unpaired): drop the cached token, log in again and retry a few times.
   */
  async #authed<T>(path: string, params: Record<string, ParamValue> = {}): Promise<T> {
    return this.#logged(path, async () => {
      let lastError: unknown;
      for (let attempt = 0; attempt <= RETRIES; attempt += 1) {
        // The token from the OAuth grant is tried first; a failure falls back to logging in. A login that mPG
        // rejects throws its own message (the device is unpaired), which is not retried here.
        const accessToken =
          attempt === 0 && this.#accessToken ? this.#accessToken : await this.#cachedToken();
        try {
          return await this.#call<T>(path, { ...params, access_token: accessToken });
        } catch (error) {
          if (!(error instanceof MpgError) || error.status !== 500) throw error;
          lastError = error;
          this.#tokens.delete(`${this.#baseUrl}|${this.#credential.clientId}`);
          if (attempt < RETRIES) await sleep(RETRY_DELAY_MS * (attempt + 1));
        }
      }
      withMessage(lastError, TEMPORARY);
    });
  }

  /** Calls an endpoint that needs no credential. */
  #public<T>(path: string, params: Record<string, ParamValue> = {}): Promise<T> {
    return this.#logged(path, () => this.#call<T>(path, params));
  }

  #call<T>(path: string, params: Record<string, ParamValue>): Promise<T> {
    return post<T>(this.#fetch, this.#baseUrl, path, params);
  }

  /** Runs `request`, logging its outcome and time; a failure is logged by its message, which carries no secrets. */
  async #logged<T>(op: string, request: () => Promise<T>): Promise<T> {
    const started = Date.now();
    try {
      const result = await request();
      const ms = Date.now() - started;
      this.#log.info(`mpg ${op} ok ${ms}ms`, { op, ok: true, ms, ...sizeOf(result) });
      return result;
    } catch (error) {
      const ms = Date.now() - started;
      this.#log.warn(`mpg ${op} failed ${ms}ms`, {
        op,
        ok: false,
        ms,
        ...failureFields(error as Error),
      });
      throw error;
    }
  }

  // ---- grades ---------------------------------------------------------------------------------------------

  /** The user's courses of study, with averages and ECTS totals. */
  async studies(): Promise<StudyCourse[]> {
    return asArray<StudyCourse>(await this.#authed('grades/student/courses'), 'grades/student/courses');
  }

  /** The subjects and grades of one course of study. */
  async grades(courseId: number, termNumber: number): Promise<GradeSubject[]> {
    return asArray<GradeSubject>(
      await this.#authed('grades/student/classes', { course_id: courseId, term_number: termNumber }),
      'grades/student/classes',
    );
  }

  // ---- timetable ------------------------------------------------------------------------------------------

  /** The schedules the user may view (one per course of study). */
  async timetableCourses(): Promise<TimetableCourse[]> {
    return asArray<TimetableCourse>(
      await this.#authed('timetable/student/courses'),
      'timetable/student/courses',
    );
  }

  /** Classes in a time range, in Unix seconds. */
  async timetable(
    courseId: number,
    from: number,
    to: number,
    year: number,
    sem: number,
  ): Promise<TimetableEvent[]> {
    return asArray<TimetableEvent>(
      await this.#authed('timetable/student/timetable', {
        course_id: courseId,
        from_timestamp: from,
        to_timestamp: to,
        year,
        sem,
      }),
      'timetable/student/timetable',
    );
  }

  // ---- dean's office --------------------------------------------------------------------------------------

  async messages(limit: number, offset: number): Promise<MessageList> {
    const list = await this.#authed<Partial<MessageList> | null>('messages/all', { limit, offset });
    return { count: list?.count ?? 0, data: asArray(list?.data, 'messages/all') };
  }

  message(id: number): Promise<MessageDetail> {
    return this.#authed('messages/detail', { id });
  }

  // ---- account --------------------------------------------------------------------------------------------

  mfaRequests(): Promise<MfaRequest> {
    return this.#authed('login/mfa/requests');
  }

  notificationSettings(): Promise<NotificationSettings> {
    return this.#authed('notifications/user-settings');
  }

  // ---- news and events ------------------------------------------------------------------------------------

  async news(): Promise<NewsItem[]> {
    return asArray<NewsItem>(await this.#public('news/'), 'news/');
  }

  async events(): Promise<NewsEvent[]> {
    return asArray<NewsEvent>(await this.#public('news/events'), 'news/events');
  }

  // ---- campus ---------------------------------------------------------------------------------------------

  async buildings(): Promise<CampusBuilding[]> {
    return asArray<CampusBuilding>(await this.#public('campus/buildings'), 'campus/buildings');
  }

  async rooms(): Promise<CampusRoom[]> {
    return asArray<CampusRoom>(await this.#public('campus/rooms'), 'campus/rooms');
  }

  async units(): Promise<CampusUnit[]> {
    return asArray<CampusUnit>(await this.#public('campus/units'), 'campus/units');
  }

  async employees(): Promise<CampusEmployee[]> {
    return asArray<CampusEmployee>(await this.#public('campus/employees'), 'campus/employees');
  }

  async navigate(
    fromBuilding: number,
    fromRoom: number,
    toBuilding: number,
    toRoom: number,
  ): Promise<CampusRoute[]> {
    return asArray<CampusRoute>(
      await this.#public('campus/navigate', {
        fromB: fromBuilding,
        fromR: fromRoom,
        toB: toBuilding,
        toR: toRoom,
      }),
      'campus/navigate',
    );
  }

  // ---- links ----------------------------------------------------------------------------------------------

  async offerLinks(): Promise<LinkOffer[]> {
    return asArray<LinkOffer>(await this.#public('links/offer'), 'links/offer');
  }

  guideLinks(): Promise<GuideLinks> {
    return this.#public('links/guide');
  }
}

/**
 * The API sends lists as arrays; a record with no items (or an old semester) may come back as null, which is an
 * empty list. Anything else is not a usable answer and must not look like "no results".
 */
function asArray<T>(value: unknown, path: string): T[] {
  if (value === null || value === undefined) return [];
  if (!Array.isArray(value)) {
    throw new MpgTransportError(`The mPG API returned something other than a list for ${path}`);
  }
  return value as T[];
}

/** A short, non-sensitive description of a result for the log: how many items, or how many bytes. */
function sizeOf(result: unknown): LogFields {
  if (Array.isArray(result)) return { items: result.length };
  if (typeof result === 'object' && result !== null) {
    const data = (result as { data?: unknown }).data;
    return Array.isArray(data) ? { items: data.length } : {};
  }
  return {};
}
