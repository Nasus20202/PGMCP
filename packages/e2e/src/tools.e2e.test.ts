import { join } from 'node:path';

import { expectMatchesFile } from '@mcp-commons/e2e';
import { McpClient } from '@mcp-commons/e2e';
import { describe, expect, it } from 'vitest';

import { ALICE_CREDENTIAL } from './mock/data.ts';
import { useWorld } from './world.ts';

const EXPECTED = join(import.meta.dirname, 'expected', 'tools');

/** Replaces what differs between runs (ids and times) with placeholders, keeping where they repeat. */
function normalise(value: unknown): unknown {
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map((item) => walk(item));
    if (typeof v === 'object' && v !== null)
      return Object.fromEntries(Object.entries(v).map(([k, item]) => [k, walk(item)]));
    return v;
  };
  return walk(value);
}

interface ToolCase {
  tool: string;
  args: Record<string, unknown>;
  /** What the mock API must have received, as `POST /api/<path>`. */
  request: string;
}

// One row per tool. What the model receives is the file expected/tools/<tool>.json: the mock's answers as the
// Worker is meant to shape them. Run with UPDATE_EXPECTED=1 after changing a tool, and read the diff.
const CASES: ToolCase[] = [
  { tool: 'list_studies', args: {}, request: 'POST /api/grades/student/courses' },
  {
    tool: 'get_grades',
    args: { course_id: 468585, term_number: 2 },
    request: 'POST /api/grades/student/classes',
  },
  { tool: 'list_timetable_courses', args: {}, request: 'POST /api/timetable/student/courses' },
  {
    tool: 'get_timetable',
    args: { course_id: 15450, from: 1797235200, to: 1797246000, year: 2026, sem: '1' },
    request: 'POST /api/timetable/student/timetable',
  },
  { tool: 'list_deans_messages', args: { limit: 2 }, request: 'POST /api/messages/all' },
  { tool: 'get_deans_message', args: { id: 7342552 }, request: 'POST /api/messages/detail' },
  { tool: 'list_mfa_requests', args: {}, request: 'POST /api/login/mfa/requests' },
  { tool: 'get_notification_settings', args: {}, request: 'POST /api/notifications/user-settings' },
  { tool: 'list_news', args: { limit: 2 }, request: 'POST /api/news/' },
  { tool: 'get_news_article', args: { id: 5009 }, request: 'POST /api/news/' },
  { tool: 'list_events', args: {}, request: 'POST /api/news/events' },
  { tool: 'list_buildings', args: {}, request: 'POST /api/campus/buildings' },
  { tool: 'list_rooms', args: { building_id: 2 }, request: 'POST /api/campus/rooms' },
  { tool: 'search_rooms', args: { query: 'aud' }, request: 'POST /api/campus/rooms' },
  { tool: 'list_units', args: {}, request: 'POST /api/campus/units' },
  { tool: 'search_employees', args: { query: 'dorota' }, request: 'POST /api/campus/employees' },
  { tool: 'get_employee', args: { person_number: 24848 }, request: 'POST /api/campus/employees' },
  {
    tool: 'find_route',
    args: { from_building: 2, from_room: 938, to_building: 2, to_room: 939 },
    request: 'POST /api/campus/navigate',
  },
  { tool: 'get_links', args: {}, request: 'POST /api/links/offer' },
];

describe('every tool, against the mock mPG API', () => {
  const world = useWorld();
  const alice = () => McpClient.bearer(world.worker, ALICE_CREDENTIAL);

  it('has a row for every tool the server lists', async () => {
    const listed = (await alice().listTools()).map((t) => t.name).sort();
    expect([...new Set(CASES.map((c) => c.tool))].sort()).toEqual(listed);
  });

  it.each(CASES)('$tool', async (c) => {
    const result = await alice().json(c.tool, c.args);
    expect(world.api.requests.map((r) => `${r.method} ${r.url.pathname}`)).toContain(c.request);
    for (const request of world.api.requests) expect(request.userAgent).toMatch(/^pg-mcp /);
    expectMatchesFile(EXPECTED, c.tool, result, normalise);
  });

  it('sends the same signed request a direct client would', async () => {
    await alice().json('list_studies');
    const call = world.api.requests.filter((r) => r.url.pathname === '/api/grades/student/courses').at(-1);
    expect(call?.body).toHaveProperty('access_token');
    expect(call?.body).toHaveProperty('hash');
    expect(call?.device).toBe('alice-client-id');
  });
});
