import { McpClient, textOf } from '@mcp-commons/e2e';
import { describe, expect, it } from 'vitest';

import { ALICE_CREDENTIAL, BOB_CREDENTIAL } from './mock/data.ts';
import { useWorld } from './world.ts';

interface Studies {
  count: number;
  studies: { course_id: number; term: number; average_grade: string }[];
}

interface Grades {
  count: number;
  subjects: { name: string; grade?: string; classes: { type: string }[] }[];
}

/** What an agent does with the tools, as a model would chain them: ids come from earlier answers. */
describe('flows', () => {
  const world = useWorld();
  const alice = () => McpClient.bearer(world.worker, ALICE_CREDENTIAL);

  it('finds a course of study, then its subjects and grades', async () => {
    const { studies } = await alice().json<Studies>('list_studies');
    const course = studies[0];
    expect(course).toBeDefined();
    const grades = await alice().json<Grades>('get_grades', {
      course_id: course?.course_id,
      term_number: course?.term,
    });
    expect(grades.count).toBe(2);
    expect(grades.subjects[0]).toMatchObject({ name: 'Elementy bioinformatyki (E:40682W0)', grade: '5' });
    expect(grades.subjects[1]?.grade).toBeUndefined();
  });

  it('finds a schedule, then its classes in a range', async () => {
    const courses = await alice().json<{ courses: { course_id: number }[] }>('list_timetable_courses');
    const courseId = courses.courses[0]?.course_id ?? 0;
    const timetable = await alice().json<{ count: number; events: { subject: string; from: number }[] }>(
      'get_timetable',
      { course_id: courseId, from: 1797235200, to: 1797858000, year: 2026, sem: '1' },
    );
    expect(timetable.count).toBe(2);
    expect(timetable.events.map((e) => e.subject)).toEqual([
      'Zespołowy projekt badawczy II',
      'Modelowanie i symulacja systemów',
    ]);
  });

  it('lists messages, pages them, and reads one in full without marking it read', async () => {
    const first = await alice().json<{ total: number; messages: { id: number; subject: string }[] }>(
      'list_deans_messages',
      { limit: 2 },
    );
    expect(first.total).toBe(3);
    expect(first.messages).toHaveLength(2);
    const second = await alice().json<{ messages: { id: number }[] }>('list_deans_messages', {
      limit: 2,
      offset: 2,
    });
    expect(second.messages).toHaveLength(1);

    const detail = await alice().json<{ id: number; body: string; read: boolean }>('get_deans_message', {
      id: first.messages[0]?.id,
    });
    expect(detail.body).toContain('Drodzy Studenci');
    expect(detail.read).toBe(false);
    expect(
      world.api.writes.every((r) => r.url.pathname.endsWith('/login') || r.url.pathname.endsWith('/pairing')),
    ).toBe(true);
  });

  it('finds a building, its rooms and a route between two of them', async () => {
    const buildings = await alice().json<{ buildings: { id: number; alias: string }[] }>('list_buildings', {
      query: 'wet',
    });
    const building = buildings.buildings[0];
    expect(building?.alias).toBe('EB');
    const rooms = await alice().json<{ rooms: { id: number; name: string }[] }>('list_rooms', {
      building_id: building?.id,
    });
    expect(rooms.rooms.map((r) => r.name)).toEqual(['NE Aud1L', 'NE 104']);
    const route = await alice().json<{ count: number }>('find_route', {
      from_building: building?.id,
      from_room: rooms.rooms[0]?.id,
      to_building: building?.id,
      to_room: rooms.rooms[1]?.id,
    });
    expect(route.count).toBe(1);
  });

  it('finds a person and their unit', async () => {
    const people = await alice().json<{ employees: { person_number: number; name: string }[] }>(
      'search_employees',
      { query: 'abdul' },
    );
    const person = people.employees[0];
    expect(person?.name).toBe('dr Dorota Abdul-Samad');
    const detail = await alice().json<{ biography?: string; affiliations: { unit?: string }[] }>(
      'get_employee',
      {
        person_number: person?.person_number,
      },
    );
    expect(detail.biography).toContain('algorytmami');
    const units = await alice().json<{ units: { id: number; name: string }[] }>('list_units', {
      query: 'algorytm',
    });
    expect(units.units[0]?.name).toBe('Katedra Algorytmów i Modelowania Systemów');
  });

  it('keeps users apart: each credential logs in as its own device', async () => {
    const bob = McpClient.bearer(world.worker, BOB_CREDENTIAL);
    await bob.json('list_studies');
    expect(world.api.requests.some((r) => r.device === 'bob-client-id')).toBe(true);
  });

  it('reports an API that is down as a tool error, not a crash', async () => {
    world.api.down = true;
    const result = await alice().call('list_studies');
    expect(result.isError).toBe(true);
    expect(textOf(result)).not.toBe('');
  });

  it('explains a 500 from the API as an unpaired device', async () => {
    world.api.tokens.clear();
    world.api.devices.clear();
    const result = await alice().call('list_studies');
    expect(result.isError).toBe(true);
    expect(textOf(result)).not.toBe('');
  });
});
