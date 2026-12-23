import { describe, expect, it } from 'vitest';

import { fakeApi, type RecordedCall, TEST_API } from '../test-utils.ts';
import { checkCredential, MpgClient, pairDevice } from './client.ts';
import { MpgError, MpgTransportError } from './errors.ts';
import { sign } from './sign.ts';

const CREDENTIAL = { clientId: 'client-id', clientSecret: 'client-secret' };

/** A fake API that answers the login handshake and then routes by path. */
function api(handlers: Record<string, (call: RecordedCall) => unknown>) {
  return fakeApi((call) => {
    const path = call.url.pathname.replace('/api/', '');
    if (path === 'auth/initlogin') return { sess: 'sess-1', timestamp: '123' };
    if (path === 'auth/login') return { access_token: 'token-1' };
    const handler = handlers[path];
    if (!handler) return new Response('not found', { status: 404 });
    return handler(call);
  });
}

const client = (fake: ReturnType<typeof fakeApi>) =>
  new MpgClient({ baseUrl: TEST_API, credential: CREDENTIAL, fetch: fake.fetch, tokens: new Map() });

describe('MpgClient', () => {
  it('logs in once and sends the access token with the signed body', async () => {
    const fake = api({ 'grades/student/courses': () => [] });
    await client(fake).studies();
    const paths = fake.calls.map((c) => c.url.pathname);
    expect(paths).toEqual(['/api/auth/initlogin', '/api/auth/login', '/api/grades/student/courses']);
    const call = fake.calls[2];
    expect(call?.body).toMatchObject({ access_token: 'token-1' });
    expect((call?.body as { hash: string }).hash).toBe(await sign({ access_token: 'token-1' }));
    expect(call?.headers.get('User-Agent')).toMatch(/^pg-mcp /);
  });

  it('reuses the access token across calls in one client', async () => {
    const fake = api({ 'grades/student/courses': () => [], 'messages/all': () => ({ count: 0, data: [] }) });
    const c = client(fake);
    await c.studies();
    await c.messages(20, 0);
    expect(fake.calls.filter((x) => x.url.pathname === '/api/auth/login')).toHaveLength(1);
  });

  it('re-logs in once when an authenticated call fails', async () => {
    let attempts = 0;
    const fake = fakeApi((call) => {
      const path = call.url.pathname.replace('/api/', '');
      if (path === 'auth/initlogin') return { sess: `s${++attempts}`, timestamp: '1' };
      if (path === 'auth/login') return { access_token: `token-${attempts}` };
      if (attempts === 1) return new Response('{}', { status: 500 });
      return [];
    });
    expect(await client(fake).studies()).toEqual([]);
    expect(fake.calls.filter((x) => x.url.pathname === '/api/auth/login')).toHaveLength(2);
  });

  it('explains a 500 on login as an unpaired device', async () => {
    const fake = fakeApi(() => new Response('{}', { status: 500 }));
    await expect(client(fake).studies()).rejects.toThrow(/rejected the login.*pair it again/);
  });

  it('explains a 500 on a call as temporary, not as an unpaired device', async () => {
    const fake = api({ 'grades/student/courses': () => new Response('{}', { status: 500 }) });
    await expect(client(fake).studies()).rejects.toThrow(/refused the request.*temporary/);
  });

  it('rejects a body that is not a list instead of reporting no results', async () => {
    const fake = api({ 'grades/student/courses': () => ({ message: 'unexpected' }) });
    await expect(client(fake).studies()).rejects.toBeInstanceOf(MpgTransportError);
  });

  it('reports another status as it is', async () => {
    const fake = api({ 'grades/student/courses': () => new Response('{}', { status: 403 }) });
    await expect(client(fake).studies()).rejects.toThrow(/HTTP 403/);
  });

  it('fails when the login handshake has no challenge or token', async () => {
    const noChallenge = fakeApi(() => ({}));
    await expect(client(noChallenge).studies()).rejects.toBeInstanceOf(MpgTransportError);
    const noToken = fakeApi((call) =>
      call.url.pathname.endsWith('initlogin') ? { sess: 's', timestamp: '1' } : {},
    );
    await expect(client(noToken).studies()).rejects.toBeInstanceOf(MpgTransportError);
  });

  it('treats a null list from the API as an empty one (old semesters send null)', async () => {
    const fake = api({
      'grades/student/courses': () => null,
      'grades/student/classes': () => null,
      'timetable/student/courses': () => null,
      'timetable/student/timetable': () => null,
      'messages/all': () => null,
      'news/': () => null,
      'news/events': () => null,
      'campus/buildings': () => null,
      'campus/rooms': () => null,
      'campus/units': () => null,
      'campus/employees': () => null,
      'campus/navigate': () => null,
      'links/offer': () => null,
    });
    const c = client(fake);
    expect(await c.studies()).toEqual([]);
    expect(await c.grades(1, 1)).toEqual([]);
    expect(await c.timetableCourses()).toEqual([]);
    expect(await c.timetable(1, 0, 1, 2026, 1)).toEqual([]);
    expect(await c.messages(20, 0)).toEqual({ count: 0, data: [] });
    expect(await c.news()).toEqual([]);
    expect(await c.events()).toEqual([]);
    expect(await c.buildings()).toEqual([]);
    expect(await c.rooms()).toEqual([]);
    expect(await c.units()).toEqual([]);
    expect(await c.employees()).toEqual([]);
    expect(await c.navigate(1, 1, 1, 1)).toEqual([]);
    expect(await c.offerLinks()).toEqual([]);
  });

  it('calls the public endpoints without logging in', async () => {
    const fake = api({ 'links/guide': () => ({ pl: 'https://a', en: 'https://b' }) });
    expect(await client(fake).guideLinks()).toEqual({ pl: 'https://a', en: 'https://b' });
    expect(fake.calls.map((c) => c.url.pathname)).toEqual(['/api/links/guide']);
  });

  it('passes the parameters of each authenticated endpoint', async () => {
    const fake = api({
      'grades/student/classes': () => [],
      'timetable/student/courses': () => [],
      'timetable/student/timetable': () => [],
      'messages/detail': () => ({ id: 1 }),
      'login/mfa/requests': () => ({ error: 'no mfa request' }),
      'notifications/user-settings': () => ({ items: [] }),
    });
    const c = client(fake);
    await c.grades(468585, 2);
    await c.timetableCourses();
    await c.timetable(15450, 100, 200, 2026, 1);
    await c.message(7342552);
    await c.mfaRequests();
    await c.notificationSettings();
    const bodies = Object.fromEntries(
      fake.calls
        .filter(
          (x) =>
            x.url.pathname.includes('student') ||
            x.url.pathname.includes('messages') ||
            x.url.pathname.includes('mfa') ||
            x.url.pathname.includes('notifications'),
        )
        .map((x) => [x.url.pathname.slice(5), x.body]),
    );
    expect(bodies['grades/student/classes']).toMatchObject({ course_id: 468585, term_number: 2 });
    expect(bodies['timetable/student/timetable']).toMatchObject({
      course_id: 15450,
      from_timestamp: 100,
      to_timestamp: 200,
      year: 2026,
      sem: 1,
    });
    expect(bodies['messages/detail']).toMatchObject({ id: 7342552 });
  });

  it('passes the campus parameters', async () => {
    const fake = api({
      'campus/navigate': () => [],
      'campus/buildings': () => [],
      'campus/rooms': () => [],
      'campus/units': () => [],
      'campus/employees': () => [],
      'news/': () => [],
      'news/events': () => [],
      'links/offer': () => [],
    });
    const c = client(fake);
    await c.navigate(1, 2, 3, 4);
    await c.buildings();
    await c.rooms();
    await c.units();
    await c.employees();
    await c.news();
    await c.events();
    await c.offerLinks();
    const navigate = fake.calls.find((x) => x.url.pathname.endsWith('campus/navigate'));
    expect(navigate?.body).toMatchObject({ fromB: 1, fromR: 2, toB: 3, toR: 4 });
  });
});

describe('pairDevice', () => {
  it('runs the two-step pairing and returns the client id and secret', async () => {
    const fake = fakeApi((call) => {
      if (call.url.pathname.endsWith('initpairing')) return { sess: 's', timestamp: '1' };
      return { client_id: 'cid', client_secret: 'csec' };
    });
    expect(await pairDevice(TEST_API, { userId: '1409499', n: 'abc', device: 'pg-mcp' }, fake.fetch)).toEqual(
      {
        clientId: 'cid',
        clientSecret: 'csec',
      },
    );
    expect(fake.calls[1]?.body).toMatchObject({
      user_id: '1409499',
      n: 'abc',
      sess: 's',
      timestamp: '1',
      device: 'pg-mcp',
    });
  });

  it('fails when the API does not answer the challenge or the pairing', async () => {
    await expect(
      pairDevice(TEST_API, { userId: '1', n: 'a', device: 'd' }, fakeApi(() => ({})).fetch),
    ).rejects.toBeInstanceOf(MpgTransportError);
    const noSecret = fakeApi((call) =>
      call.url.pathname.endsWith('initpairing') ? { sess: 's', timestamp: '1' } : { client_id: 'cid' },
    );
    await expect(
      pairDevice(TEST_API, { userId: '1', n: 'a', device: 'd' }, noSecret.fetch),
    ).rejects.toBeInstanceOf(MpgTransportError);
  });

  it('reports a rejected pairing as an MpgError', async () => {
    const rejected = fakeApi(() => new Response('{}', { status: 500 }));
    await expect(
      pairDevice(TEST_API, { userId: '1', n: 'a', device: 'd' }, rejected.fetch),
    ).rejects.toBeInstanceOf(MpgError);
  });
});

describe('checkCredential', () => {
  it('succeeds when the login works and fails otherwise', async () => {
    const ok = fakeApi((call) =>
      call.url.pathname.endsWith('initlogin') ? { sess: 's', timestamp: '1' } : { access_token: 't' },
    );
    await expect(checkCredential(TEST_API, CREDENTIAL, ok.fetch)).resolves.toBeUndefined();
    const bad = fakeApi(() => new Response('{}', { status: 500 }));
    await expect(checkCredential(TEST_API, CREDENTIAL, bad.fetch)).rejects.toBeInstanceOf(MpgError);
  });
});
