import { createHash } from 'node:crypto';

import {
  ALICE_DEVICE,
  API_URL,
  APP_SECRET,
  BOB_DEVICE,
  DATA,
  type MockDevice,
  OTHER_API_URL,
} from './data.ts';

/** One request that reached the mock, with the credential kept for assertions. */
export interface RecordedRequest {
  method: string;
  url: URL;
  /** The device the request was authenticated as, or undefined for public calls. */
  device?: string;
  /** The access token the request carried, in the body. */
  accessToken?: string;
  /** The parsed JSON body. */
  body?: Record<string, unknown>;
  userAgent: string;
}

/** What the mock answers for a pairing link. */
export interface PairingSession {
  userId: string;
  n: string;
  sess?: string;
  timestamp?: string;
  device?: MockDevice;
}

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');

/** The signature the Worker must send: the values of the other parameters, sorted by key, plus the app secret. */
export function expectedHash(body: Record<string, unknown>): string {
  const joined = Object.keys(body)
    .filter((k) => k !== 'hash')
    .sort()
    .map((k) => String(body[k]))
    .join('');
  return sha256(joined + APP_SECRET);
}

/** An error the mPG API reports: always a generic 500 with a ProblemDetails body. */
export class MpgException extends Error {
  override name = 'MpgException';
  readonly status: number;

  constructor(status = 500) {
    super('Internal Server Error');
    this.status = status;
  }

  toResponse(): Response {
    return Response.json(
      {
        type: 'https://tools.ietf.org/html/rfc2616#section-10',
        title: 'An error occurred',
        status: this.status,
        detail: 'Internal Server Error',
      },
      { status: this.status },
    );
  }
}

let counter = 0;
const newToken = () => `token-${String(++counter).padStart(4, '0')}`;

/**
 * A stand-in for the mPG API, faithful to what the real one does: every call is a signed POST, a login handshake
 * issues an access token (a new login invalidating the old one), authenticated calls need a live token, and
 * everything else is the generic 500.
 */
export class MockMpg {
  readonly origin: string;
  readonly requests: RecordedRequest[] = [];
  /** Set to make every request fail as if the API were down. */
  down = false;
  /** The devices the API knows about (paired), by client id. */
  readonly devices = new Map<string, MockDevice>();
  /** Access tokens currently valid, by token: the device they belong to. */
  readonly tokens = new Map<string, MockDevice>();
  /** Pairing links that are still valid, by user id and n. */
  readonly pairings: PairingSession[] = [];
  /** The clock, in Unix seconds; tests may move it. */
  now = () => Math.floor(Date.now() / 1000);

  constructor(options: { url: string; devices: MockDevice[] }) {
    this.origin = new URL(options.url).origin;
    this.reset();
    for (const device of options.devices) this.devices.set(device.clientId, device);
  }

  reset(): void {
    this.requests.length = 0;
    this.down = false;
    this.tokens.clear();
    this.pairings.length = 0;
    this.pairings.push({
      userId: ALICE_DEVICE.userId,
      n: 'bKf3UgYhedEUS4FC5PWZ4GAfGZEEERZbDZ7IR+JcNdE=',
    });
  }

  owns(url: URL): boolean {
    return url.origin === this.origin;
  }

  /** Requests that changed something: a pairing, or a login. */
  get writes(): RecordedRequest[] {
    return this.requests.filter(
      (r) => r.url.pathname.endsWith('/pairing') || r.url.pathname.endsWith('/login'),
    );
  }

  async handle(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const record: RecordedRequest = {
      method: request.method,
      url,
      userAgent: request.headers.get('User-Agent') ?? '',
    };
    this.requests.push(record);
    if (this.down) return new Response('Bad gateway', { status: 502 });
    try {
      if (request.method !== 'POST') throw new MpgException(500);
      const raw = await request.text();
      let body: Record<string, unknown>;
      try {
        body = JSON.parse(raw) as Record<string, unknown>;
      } catch {
        throw new MpgException(500);
      }
      record.body = body;
      if (body.hash !== expectedHash(body)) throw new MpgException(500);
      const path = url.pathname.replace(/^\/api\//, '');
      return this.#route(path, body, record);
    } catch (error) {
      if (error instanceof MpgException) return error.toResponse();
      throw error;
    }
  }

  #route(path: string, body: Record<string, unknown>, record: RecordedRequest): Response {
    const str = (key: string) => (typeof body[key] === 'string' ? body[key] : '');
    const num = (key: string) => Number(body[key] ?? 0);

    if (path === 'auth/initpairing') {
      const pairing = this.pairings.find((p) => p.userId === str('user_id'));
      if (!pairing) throw new MpgException(500);
      pairing.sess = `sess-${++counter}`;
      pairing.timestamp = String(Date.now());
      return Response.json({ sess: pairing.sess, timestamp: pairing.timestamp });
    }
    if (path === 'auth/pairing') {
      const pairing = this.pairings.find(
        (p) => p.userId === str('user_id') && p.n === str('n') && p.sess === str('sess'),
      );
      if (!pairing) throw new MpgException(500);
      const device: MockDevice = {
        clientId: `client-${++counter}`,
        clientSecret: `secret-${counter}`,
        userId: str('user_id'),
        device: str('device'),
      };
      this.devices.set(device.clientId, device);
      // A pairing token is one-time.
      this.pairings.splice(this.pairings.indexOf(pairing), 1);
      return Response.json({ client_id: device.clientId, client_secret: device.clientSecret });
    }
    if (path === 'auth/initlogin') {
      const device = this.devices.get(str('client_id'));
      if (!device) throw new MpgException(500);
      return Response.json({ sess: `sess-${++counter}`, timestamp: String(Date.now()) });
    }
    if (path === 'auth/login') {
      const device = this.devices.get(str('client_id'));
      if (device?.clientSecret !== str('client_secret')) throw new MpgException(500);
      // A new login invalidates the device's previous token.
      for (const [token, owner] of this.tokens) if (owner === device) this.tokens.delete(token);
      const token = newToken();
      this.tokens.set(token, device);
      record.device = device.clientId;
      record.accessToken = token;
      return Response.json({ access_token: token });
    }

    const device = this.#deviceFor(str('access_token'));
    if (
      path.startsWith('grades/') ||
      path.startsWith('timetable/') ||
      path.startsWith('messages/') ||
      path.startsWith('login/') ||
      path.startsWith('notifications/')
    ) {
      if (!device) throw new MpgException(500);
      record.device = device.clientId;
      record.accessToken = str('access_token');
    }

    switch (path) {
      case 'grades/student/courses':
        return Response.json(DATA.studies);
      case 'grades/student/classes':
        return Response.json(num('course_id') === 468585 ? DATA.subjects : []);
      case 'timetable/student/courses':
        return Response.json(DATA.timetableCourses);
      case 'timetable/student/timetable':
        return Response.json(num('course_id') === 15450 ? DATA.timetable : []);
      case 'messages/all': {
        const limit = num('limit') || 20;
        const offset = num('offset') || 0;
        return Response.json({
          count: DATA.messages.length,
          data: DATA.messages.slice(offset, offset + limit),
        });
      }
      case 'messages/detail':
        return Response.json({ ...DATA.messageDetail, id: num('id') });
      case 'login/mfa/requests':
        return Response.json(DATA.mfa);
      case 'notifications/user-settings':
        return Response.json(DATA.notificationSettings);
      case 'news/':
        return Response.json(DATA.news);
      case 'news/events':
        return Response.json(DATA.events);
      case 'campus/buildings':
        return Response.json(DATA.buildings);
      case 'campus/rooms':
        return Response.json(DATA.rooms);
      case 'campus/units':
        return Response.json(DATA.units);
      case 'campus/employees':
        return Response.json(DATA.employees);
      case 'campus/navigate':
        return Response.json(DATA.navigate);
      case 'links/offer':
        return Response.json(DATA.offer);
      case 'links/guide':
        return Response.json(DATA.guide);
      default:
        throw new MpgException(500);
    }
  }

  #deviceFor(token: string): MockDevice | undefined {
    return this.tokens.get(token);
  }
}

/** Everything the Worker can reach. A request to any host that is not a registered API is recorded as `stray`. */
export class MockNetwork {
  readonly apis: MockMpg[];
  readonly stray: URL[] = [];
  /** The Worker's default mPG API. */
  readonly api: MockMpg;
  /** A second API, which callers may select when the Worker allows it. */
  readonly other: MockMpg;

  constructor(api: MockMpg, other: MockMpg) {
    this.api = api;
    this.other = other;
    this.apis = [api, other];
  }

  reset(): void {
    this.stray.length = 0;
    for (const api of this.apis) api.reset();
  }

  /** Pass this as the Worker's outbound service. */
  readonly fetch = async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    const api = this.apis.find((a) => a.owns(url));
    if (api) return api.handle(request);
    this.stray.push(url);
    return new Response('Unknown host', { status: 502 });
  };
}

/** The two mock APIs (the default and another) and the network between them, freshly made. */
export function mockApis(): { api: MockMpg; other: MockMpg; network: MockNetwork } {
  const api = new MockMpg({ url: API_URL, devices: [ALICE_DEVICE, BOB_DEVICE] });
  const other = new MockMpg({ url: OTHER_API_URL, devices: [] });
  return { api, other, network: new MockNetwork(api, other) };
}
