import { McpClient, rpc } from '@mcp-commons/e2e';
import { describe, expect, it } from 'vitest';

import { ALICE_CREDENTIAL } from './mock/data.ts';
import { useWorld } from './world.ts';

/** What every tool may send to the API: the signed POSTs the Worker knows, and nothing else. */
const ALLOWED_REQUESTS = [
  /^POST \/api\/auth\/(initlogin|login)$/,
  /^POST \/api\/(grades\/student\/(courses|classes)|timetable\/student\/(courses|timetable)|messages\/(all|detail)|login\/mfa\/requests|notifications\/user-settings)$/,
  /^POST \/api\/(news\/|news\/events|campus\/(buildings|rooms|units|employees|navigate)|links\/(offer|guide))$/,
];

describe('security', () => {
  const world = useWorld({}, { clearLogs: true });
  const alice = () => McpClient.bearer(world.worker, ALICE_CREDENTIAL);

  it('only ever makes the requests it knows, even when a model tries to steer it elsewhere', async () => {
    const attempts: [string, Record<string, unknown>][] = [
      ['get_grades', { course_id: '../v1/account', term_number: 1 }],
      ['get_timetable', { course_id: 1, from: -1, to: 1, year: 1, sem: 'x' }],
      ['get_deans_message', { id: 0 }],
      ['get_news_article', { id: 1 }],
      ['list_rooms', { building_id: 1, limit: 100000 }],
      ['search_rooms', { query: '../../etc/passwd' }],
      ['list_studies', { api: 'https://evil.example.org' }],
    ];
    for (const [tool, args] of attempts) await alice().call(tool, args);
    for (const tool of (await alice().listTools()).map((t) => t.name)) await alice().call(tool, {});

    for (const request of world.api.requests) {
      const line = `${request.method} ${request.url.pathname}`;
      expect(
        ALLOWED_REQUESTS.some((r) => r.test(line)),
        line,
      ).toBe(true);
      expect(request.method).toBe('POST');
      expect(request.url.search).toBe('');
    }
    expect(world.network.stray).toEqual([]);
  });

  it('marks every tool read-only, so clients do not ask before reading', async () => {
    const tools = await alice().listTools();
    for (const tool of tools)
      expect(tool.annotations, tool.name).toMatchObject({ readOnlyHint: true, destructiveHint: false });
  });

  it('never logs the credential, the access token or message text', async () => {
    await alice().json('list_deans_messages', { limit: 1 });
    await alice().json('get_deans_message', { id: 7342552 });
    const raw = await world.worker.rawLogs();
    expect(raw).toContain('[tool] list_deans_messages');
    for (const secret of [ALICE_CREDENTIAL, 'alice-client-secret', 'Drodzy Studenci'])
      expect(raw).not.toContain(secret);
  });

  it('identifies callers in logs only by IP and a token fingerprint', async () => {
    await rpc(
      world.worker,
      { Authorization: `Bearer ${ALICE_CREDENTIAL}`, 'CF-Connecting-IP': '203.0.113.4' },
      'tools/list',
    );
    const line = (await world.worker.logs()).find((l) => l.msg.startsWith('[http] POST /mcp'));
    expect(line).toMatchObject({
      ip: '203.0.113.4',
      tokenId: expect.stringMatching(/^[0-9a-f]{12}$/) as string,
    });
  });

  it('does not follow a redirect from the API', async () => {
    const original = world.api.handle.bind(world.api);
    world.api.handle = () =>
      Promise.resolve(
        new Response(null, { status: 302, headers: { Location: 'https://evil.example/steal' } }),
      );
    try {
      const result = await alice().call('list_studies');
      expect(result.isError).toBe(true);
      expect(world.network.stray).toEqual([]);
    } finally {
      world.api.handle = original;
    }
  });
});
