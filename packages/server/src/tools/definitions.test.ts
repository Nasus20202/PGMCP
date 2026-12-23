import { describe, expect, it } from 'vitest';

import { callTool, resultJson, setup } from '../app-test-utils.ts';
import { ToolName } from './names.ts';

const login = (call: { url: URL }) => {
  if (call.url.pathname.endsWith('initlogin')) return { sess: 's', timestamp: '1' };
  if (call.url.pathname.endsWith('login')) return { access_token: 'token' };
  return undefined;
};

const studies = [
  {
    studentOnCourseId: 468585,
    name: 'Informatyka II',
    averageGrade: '4,767',
    debtEcts: 0,
    overallEcts: 30,
    term: 2,
  },
];
const subjects = [
  {
    studentOnSubjectId: 9910168,
    name: 'Elementy bioinformatyki (E:40682W0)',
    ects: '2',
    grade: '5',
    gradeDate: '2026-02-01',
    teacher: 'dr Krzysztof Pastuszak',
    acceptedGrade: true,
    active: false,
    semester: '2026/2027 - zimowy',
    classes: [
      {
        type: 'Wykład',
        typeEn: 'Lecture',
        teacher: 'dr Krzysztof Pastuszak',
        gradeFinale: '5',
        passed: true,
        partialGrades: [],
      },
    ],
  },
];
const timetableCourses = [
  {
    id: 15450,
    name: 'Informatyka',
    study_level: 'II stopnia',
    study_kind: 'stacjonarne',
    department: 'WETI',
    semesters: [],
  },
];
const timetableEvents = [
  {
    id: 264592,
    subject_id: 403502,
    subject_name: 'Zespołowy projekt badawczy II',
    class_kind: 'P',
    from_timestamp: '1797235200',
    to_timestamp: '1797246000',
    room_id: 938,
    room_name: 'NE Aud1L',
    building_alias: 'WETI B',
    teacher_id: 3069,
    groups: null,
    groups_names: null,
    courses_names: null,
    courses_aliases: null,
  },
];
const messages = {
  count: 2,
  data: [
    {
      id: 7342552,
      subject: 'Życzenia',
      from: 'Moja PG',
      timestamp: '1797857901',
      read: false,
      summary: null,
    },
    {
      id: 7326268,
      subject: 'Stypendium',
      from: 'Moja PG',
      timestamp: '1797415747',
      read: true,
      summary: 'x',
    },
  ],
};
const news = [
  {
    id: 5009,
    created_at: '2026-12-21 09:11:23',
    modified_at: '2026-12-21 09:26:20',
    language: 'pl',
    title: 'Pierwszy e-dyplom',
    subtitle: '<p>W mediach</p>',
    body: '<p>Body</p>',
    author: 'Redakcja',
    image: null,
    image_small: null,
  },
  {
    id: 5010,
    created_at: '2026-12-20 09:00:00',
    modified_at: '2026-12-20 09:00:00',
    language: 'en',
    title: 'First e-diploma',
    subtitle: '<p>In the media</p>',
    body: '<p>Body</p>',
    author: null,
    image: null,
    image_small: null,
  },
];
const events = [
  {
    id: 5008,
    allDay: false,
    start: '2027-01-13 00:00:00',
    end: '2027-01-13 23:59:00',
    title: 'Gala',
    color: '#052f52',
    content: '<p>Gala</p>',
    location: 'Aula',
    locationUrl: null,
    image: null,
    lang: 'pl',
  },
  {
    id: 5009,
    allDay: true,
    start: '2027-02-01 00:00:00',
    end: '2027-02-01 23:59:00',
    title: 'Fair',
    color: '#052f52',
    content: '<p>Fair</p>',
    location: null,
    locationUrl: null,
    image: null,
    lang: 'en',
  },
];
const buildings = [
  {
    id: 1,
    name: 'Gmach Główny',
    alias: 'GG',
    number: '1',
    address: 'Gdańsk ul. Narutowicza 11/12',
    lat: '54.3716273',
    lon: '18.6193103',
    x: 3503,
    y: 3300,
    floors: [{ id: 0, name: '0', url: 'http://x' }],
    initial_floor: 0,
  },
  {
    id: 2,
    name: 'WETI A',
    alias: 'EA',
    number: '2',
    address: 'Gdańsk',
    lat: '54.37',
    lon: '18.62',
    x: 1,
    y: 2,
    floors: [],
    initial_floor: 0,
  },
];
const rooms = [
  {
    id: 2218,
    name: 'NE 104',
    building_id: 2,
    floor_id: 1,
    square_footage: 74.8,
    max_persons: 60,
    basic_use_type: 'Sala dydaktyczna',
    room_admin: 'WETI',
    x: 1,
    y: 2,
    is_didactic: true,
  },
  {
    id: 2219,
    name: 'AUD.KOW.',
    building_id: 1,
    floor_id: 0,
    square_footage: 200,
    max_persons: 300,
    basic_use_type: 'Audytorium',
    room_admin: 'Centrum',
    x: 1,
    y: 2,
    is_didactic: true,
  },
];
const units = [
  { id: 25, parent_id: 2, name: 'Katedra Algorytmów', symbol: 'KAMS', engName: 'Department of Algorithms' },
  { id: 26, parent_id: null, name: 'Administracja', symbol: 'ADM', engName: null },
];
const employees = [
  {
    personNumber: 24848,
    firstName: 'Dorota',
    lastName: 'Abdul-Samad',
    title: 'dr',
    email: 'dorsamad@pg.edu.pl',
    preferred_position: 'Adiunkt',
    preferred_phone: '+48 58 348 61 30',
    affiliation: [
      {
        position: 'Adiunkt',
        unit: 'Katedra Algorytmów',
        unitId: 25,
        phone: null,
        room: 'NE 104',
        kind: 'Stanowisko',
        hiringUnit: 'WETI',
      },
    ],
    biography_note: 'Bio',
    message: null,
    photo_url: null,
    website_url: 'https://example.org',
  },
  {
    personNumber: 24849,
    firstName: 'Jan',
    lastName: 'Kowalski',
    title: null,
    email: null,
    preferred_position: null,
    preferred_phone: null,
    affiliation: null,
    biography_note: null,
    message: null,
    photo_url: null,
    website_url: null,
  },
];

function fake() {
  return setup((call) => {
    const path = call.url.pathname.replace('/api/', '');
    const fixed = login(call);
    if (fixed) return fixed;
    switch (path) {
      case 'grades/student/courses':
        return studies;
      case 'grades/student/classes':
        return subjects;
      case 'timetable/student/courses':
        return timetableCourses;
      case 'timetable/student/timetable':
        return timetableEvents;
      case 'messages/all': {
        const { limit = 20, offset = 0 } = (call.body ?? {}) as { limit?: number; offset?: number };
        return { count: messages.count, data: messages.data.slice(offset, offset + limit) };
      }
      case 'messages/detail':
        return {
          id: 7342552,
          subject: 'Życzenia',
          from: 'Moja PG',
          body: 'Treść',
          timestamp: '1797857901',
          read: false,
        };
      case 'login/mfa/requests':
        return { error: 'no mfa request' };
      case 'notifications/user-settings':
        return { items: [{ groupName: 'grade', isAllowed: true }] };
      case 'news/':
        return news;
      case 'news/events':
        return events;
      case 'campus/buildings':
        return buildings;
      case 'campus/rooms':
        return rooms;
      case 'campus/units':
        return units;
      case 'campus/employees':
        return employees;
      case 'campus/navigate':
        return [
          { outside: [], inside: { building_id: '2', floor: '1', path: [{ x: '1', y: '2', id: 'p1' }] } },
        ];
      case 'links/offer':
        return [{ depName: 'w_eti', link: 'https://ects.pg.edu.pl/pl/faculties/WETI' }];
      case 'links/guide':
        return { pl: 'https://pg.edu.pl/samodzielnik', en: 'https://pg.edu.pl/en/admission' };
      default:
        return new Response('not found', { status: 404 });
    }
  });
}

describe('tools', () => {
  it('list_studies', async () => {
    const { app } = fake();
    expect(resultJson(await callTool(app, ToolName.ListStudies))).toEqual({
      total: 1,
      count: 1,
      studies: [
        {
          course_id: 468585,
          name: 'Informatyka II',
          average_grade: '4,767',
          term: 2,
          ects: 30,
          ects_debt: 0,
        },
      ],
    });
  });

  it('get_grades', async () => {
    const { app } = fake();
    expect(
      resultJson(await callTool(app, ToolName.GetGrades, { course_id: 468585, term_number: 2 })),
    ).toEqual({
      total: 1,
      count: 1,
      subjects: [
        {
          subject_id: 9910168,
          name: 'Elementy bioinformatyki (E:40682W0)',
          ects: '2',
          grade: '5',
          grade_date: '2026-02-01',
          teacher: 'dr Krzysztof Pastuszak',
          accepted: true,
          active: false,
          semester: '2026/2027 - zimowy',
          classes: [
            {
              type: 'Wykład',
              type_en: 'Lecture',
              teacher: 'dr Krzysztof Pastuszak',
              final_grade: '5',
              passed: true,
            },
          ],
        },
      ],
    });
  });

  it('list_timetable_courses', async () => {
    const { app } = fake();
    expect(resultJson(await callTool(app, ToolName.ListTimetableCourses))).toEqual({
      total: 1,
      count: 1,
      courses: [
        {
          course_id: 15450,
          name: 'Informatyka',
          study_level: 'II stopnia',
          study_kind: 'stacjonarne',
          department: 'WETI',
        },
      ],
    });
  });

  it('get_timetable', async () => {
    const { app } = fake();
    const result = resultJson<{ count: number; events: Record<string, unknown>[] }>(
      await callTool(app, ToolName.GetTimetable, {
        course_id: 15450,
        from: 1797235200,
        to: 1797246000,
        year: 2026,
        sem: '1',
      }),
    );
    expect(result.count).toBe(1);
    expect(result.events[0]).toMatchObject({
      id: 264592,
      subject: 'Zespołowy projekt badawczy II',
      kind: 'P',
      from: 1797235200,
      to: 1797246000,
      from_iso: '2026-12-14T09:00:00+01:00',
      to_iso: '2026-12-14T12:00:00+01:00',
      room: 'NE Aud1L',
      building: 'WETI B',
    });
  });

  it('get_timetable sorts by start time and reads dates as Warsaw days', async () => {
    const { app } = setup((call) => {
      const path = call.url.pathname.replace('/api/', '');
      const fixed = login(call);
      if (fixed) return fixed;
      if (path === 'timetable/student/courses') return timetableCourses;
      if (path === 'campus/employees') return employees;
      if (path === 'timetable/student/timetable') {
        return [
          { ...timetableEvents[0], id: 2, from_timestamp: '1797850800', to_timestamp: '1797858000' },
          { ...timetableEvents[0], id: 1 },
        ];
      }
      return new Response('not found', { status: 404 });
    });
    const result = resultJson<{ events: { id: number }[] }>(
      await callTool(app, ToolName.GetTimetable, { from_date: '2026-12-14', to_date: '2026-12-27' }),
    );
    expect(result.events.map((e) => e.id)).toEqual([1, 2]);
  });

  it('list_deans_messages and get_deans_message', async () => {
    const { app } = fake();
    const list = resultJson<{ total: number; count: number; messages: Record<string, unknown>[] }>(
      await callTool(app, ToolName.ListDeansMessages, { limit: 1 }),
    );
    expect(list.total).toBe(2);
    expect(list.count).toBe(1);
    expect(list.messages[0]).toMatchObject({
      id: 7342552,
      subject: 'Życzenia',
      from: 'Moja PG',
      read: false,
      date: '2026-12-21T13:58:21+01:00',
    });
    expect(resultJson(await callTool(app, ToolName.GetDeansMessage, { id: 7342552 }))).toMatchObject({
      id: 7342552,
      body: 'Treść',
    });
  });

  it('list_mfa_requests with none and with one', async () => {
    const { app } = fake();
    expect(resultJson(await callTool(app, ToolName.ListMfaRequests))).toEqual({
      pending: 0,
      total: 0,
      count: 0,
      requests: [],
    });
    const one = setup((call) => {
      const fixed = login(call);
      if (fixed) return fixed;
      return { token: 'abc', userAgent: 'Chrome' };
    });
    expect(resultJson(await callTool(one.app, ToolName.ListMfaRequests))).toEqual({
      pending: 1,
      requests: [{ token: 'abc', user_agent: 'Chrome' }],
    });
  });

  it('get_notification_settings', async () => {
    const { app } = fake();
    expect(resultJson(await callTool(app, ToolName.GetNotificationSettings))).toEqual({
      total: 1,
      count: 1,
      items: [{ group: 'grade', allowed: true }],
    });
  });

  it('list_news filters by query and language, and get_news_article reads one', async () => {
    const { app } = fake();
    expect(
      resultJson<{ total: number; count: number }>(
        await callTool(app, ToolName.ListNews, { language: 'en' }),
      ),
    ).toMatchObject({ total: 1, count: 1 });
    expect(
      resultJson<{ total: number }>(await callTool(app, ToolName.ListNews, { query: 'dyplom' })),
    ).toMatchObject({ total: 1 });
    expect(resultJson(await callTool(app, ToolName.GetNewsArticle, { id: 5009 }))).toMatchObject({
      id: 5009,
      body: 'Body',
    });
    expect(resultJson(await callTool(app, ToolName.GetNewsArticle, { id: 999 }))).toMatchObject({
      error: expect.stringContaining('No news article') as string,
    });
  });

  it('list_events filters by date and language, sorts by start and detects all-day events', async () => {
    const { app } = fake();
    expect(
      resultJson<{ total: number }>(
        await callTool(app, ToolName.ListEvents, { from: '2027-02-01', to: '2027-02-28' }),
      ),
    ).toMatchObject({ total: 1 });
    expect(
      resultJson<{ total: number }>(await callTool(app, ToolName.ListEvents, { language: 'pl' })),
    ).toMatchObject({ total: 1 });
    const all = resultJson<{ events: Record<string, unknown>[] }>(
      await callTool(app, ToolName.ListEvents, {}),
    );
    expect(all.events.map((e) => e.id)).toEqual([5008, 5009]);
    expect(all.events[0]).toMatchObject({
      start: '2027-01-13T00:00:00+01:00',
      end: '2027-01-13T23:59:00+01:00',
      all_day: true,
    });
  });

  it('list_buildings filters by query', async () => {
    const { app } = fake();
    expect(
      resultJson<{ count: number }>(await callTool(app, ToolName.ListBuildings, { query: 'wet' })),
    ).toMatchObject({ count: 1 });
    expect(resultJson<{ count: number }>(await callTool(app, ToolName.ListBuildings))).toMatchObject({
      count: 2,
    });
  });

  it('list_rooms filters by building and didactic', async () => {
    const { app } = fake();
    expect(
      resultJson<{ total: number }>(await callTool(app, ToolName.ListRooms, { building_id: 2 })),
    ).toMatchObject({ total: 1 });
    expect(
      resultJson<{ total: number }>(await callTool(app, ToolName.ListRooms, { didactic: false })),
    ).toMatchObject({ total: 0 });
  });

  it('search_rooms matches name, type and admin', async () => {
    const { app } = fake();
    expect(
      resultJson<{ total: number }>(await callTool(app, ToolName.SearchRooms, { query: 'aud' })),
    ).toMatchObject({ total: 1 });
    expect(
      resultJson<{ total: number }>(await callTool(app, ToolName.SearchRooms, { query: 'centrum' })),
    ).toMatchObject({ total: 1 });
  });

  it('list_units filters by query', async () => {
    const { app } = fake();
    expect(
      resultJson<{ count: number }>(await callTool(app, ToolName.ListUnits, { query: 'algorytm' })),
    ).toMatchObject({ count: 1 });
    expect(resultJson<{ count: number }>(await callTool(app, ToolName.ListUnits))).toMatchObject({
      count: 2,
    });
  });

  it('search_employees and get_employee', async () => {
    const { app } = fake();
    expect(
      resultJson<{ total: number; employees: Record<string, unknown>[] }>(
        await callTool(app, ToolName.SearchEmployees, { query: 'dorota' }),
      ),
    ).toMatchObject({ total: 1 });
    expect(
      resultJson<{ total: number }>(
        await callTool(app, ToolName.SearchEmployees, { query: 'katedra algorytmów' }),
      ),
    ).toMatchObject({ total: 1 });
    expect(resultJson(await callTool(app, ToolName.GetEmployee, { person_number: 24848 }))).toMatchObject({
      name: 'dr Dorota Abdul-Samad',
      website: 'https://example.org',
      biography: 'Bio',
    });
    expect(resultJson(await callTool(app, ToolName.GetEmployee, { person_number: 1 }))).toMatchObject({
      error: expect.stringContaining('No employee') as string,
    });
  });

  it('find_route', async () => {
    const { app } = fake();
    expect(
      resultJson<{ count: number }>(
        await callTool(app, ToolName.FindRoute, {
          from_building: 1,
          from_room: 2,
          to_building: 2,
          to_room: 1,
        }),
      ),
    ).toMatchObject({ count: 1 });
  });

  it('get_links', async () => {
    const { app } = fake();
    expect(resultJson(await callTool(app, ToolName.GetLinks))).toEqual({
      offer: [{ depName: 'w_eti', link: 'https://ects.pg.edu.pl/pl/faculties/WETI' }],
      guide: { pl: 'https://pg.edu.pl/samodzielnik', en: 'https://pg.edu.pl/en/admission' },
    });
  });
});
