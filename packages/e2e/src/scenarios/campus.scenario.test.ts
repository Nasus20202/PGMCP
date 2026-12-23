import { McpClient } from '@mcp-commons/e2e';
import { beforeAll, describe, it } from 'vitest';

import { ALICE_CREDENTIAL } from '../mock/data.ts';
import { expectedResponse } from './expected.ts';
import { json } from './helpers.ts';
import { useScenario } from './world.ts';

// Public data: news, events, the campus directory and links.
describe('campus', () => {
  const s = useScenario();
  let alice: McpClient;

  beforeAll(() => {
    alice = McpClient.bearer(s.worker, ALICE_CREDENTIAL);
  });

  it('list_news and get_news_article read the news', async () => {
    expectedResponse('campus/list_news', await json(alice, 'list_news', { limit: 2 }));
    expectedResponse('campus/get_news_article', await json(alice, 'get_news_article', { id: 5009 }));
  });

  it('list_events lists events in a range', async () => {
    expectedResponse(
      'campus/list_events',
      await json(alice, 'list_events', { from: '2027-01-01', to: '2027-01-31' }),
    );
  });

  it('list_buildings, list_rooms and search_rooms describe the campus', async () => {
    expectedResponse('campus/list_buildings', await json(alice, 'list_buildings'));
    expectedResponse('campus/list_rooms', await json(alice, 'list_rooms', { building_id: 2 }));
    expectedResponse('campus/search_rooms', await json(alice, 'search_rooms', { query: 'aud' }));
  });

  it('list_units, search_employees and get_employee describe the staff', async () => {
    expectedResponse('campus/list_units', await json(alice, 'list_units'));
    expectedResponse('campus/search_employees', await json(alice, 'search_employees', { query: 'dorota' }));
    expectedResponse('campus/get_employee', await json(alice, 'get_employee', { person_number: 24848 }));
  });

  it('find_route and get_links', async () => {
    expectedResponse(
      'campus/find_route',
      await json(alice, 'find_route', { from_building: 2, from_room: 938, to_building: 2, to_room: 939 }),
    );
    expectedResponse('campus/get_links', await json(alice, 'get_links'));
  });
});
