import { McpClient } from '@mcp-commons/e2e';
import { beforeAll, describe, expect, it } from 'vitest';

import { ALICE_CREDENTIAL, ALICE_PAIRING_LINK } from '../mock/data.ts';
import { expectedResponse } from './expected.ts';
import { json } from './helpers.ts';
import { useScenario } from './world.ts';

// The student's own data against the mock API: pairing, grades, timetable and messages.
describe('student', () => {
  const s = useScenario();
  let alice: McpClient;

  beforeAll(() => {
    alice = McpClient.bearer(s.worker, ALICE_CREDENTIAL);
  });

  it('list_studies lists the courses of study', async () => {
    expectedResponse('student/list_studies', await json(alice, 'list_studies'));
  });

  it('get_grades lists the subjects of one course of study', async () => {
    expectedResponse(
      'student/get_grades',
      await json(alice, 'get_grades', { course_id: 468585, term_number: 2 }),
    );
  });

  it('list_timetable_courses lists the schedules', async () => {
    expectedResponse('student/list_timetable_courses', await json(alice, 'list_timetable_courses'));
  });

  it('get_timetable lists classes in a range', async () => {
    expectedResponse(
      'student/get_timetable',
      await json(alice, 'get_timetable', {
        course_id: 15450,
        from: 1797235200,
        to: 1797246000,
        year: 2026,
        sem: '1',
      }),
    );
  });

  it('list_deans_messages and get_deans_message read the dean office messages', async () => {
    expectedResponse('student/list_deans_messages', await json(alice, 'list_deans_messages', { limit: 2 }));
    expectedResponse('student/get_deans_message', await json(alice, 'get_deans_message', { id: 7342552 }));
  });

  it('pairs a device from the QR link and reads with it', async () => {
    const res = await s.worker.fetch('/api/pair', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ link: ALICE_PAIRING_LINK, device: 'scenario' }),
    });
    expect(res.status).toBe(200);
    const { credential } = (await res.json()) as { credential: string };
    expect(await json(McpClient.bearer(s.worker, credential), 'list_studies')).toMatchObject({ count: 2 });
  });
});
