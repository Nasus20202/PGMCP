import * as z from 'zod/v4';

import { warsawIso, warsawIsoFromNaive } from '../mpg/time.ts';
import { defineTool, Kind, type ToolDefinition } from './define.ts';
import { ToolName } from './names.ts';
import {
  pickBuilding,
  pickEmployee,
  pickEvent,
  pickGrade,
  pickMessage,
  pickMessageDetail,
  pickNews,
  pickNewsArticle,
  pickRoom,
  pickStudy,
  pickTimetableCourse,
  pickTimetableEvent,
  pickUnit,
} from './shape.ts';

const unixSeconds = (what: string) =>
  z.number().int().min(0).describe(`${what} as Unix seconds, e.g. from get_timetable's own output.`);

const DAY_SECONDS = 86_400;

/** Sorts a copy of `items` by `key` ascending, so a `limit` keeps the nearest or newest entries. */
const sortedBy = <T>(items: T[], key: (item: T) => number): T[] => [...items].sort((a, b) => key(a) - key(b));

/** Midnight Warsaw time of a `YYYY-MM-DD` date, in Unix seconds. */
const dayStart = (date: string): number => Date.parse(warsawIsoFromNaive(`${date} 00:00:00`)) / 1000;

const limit = (max: number, fallback: number) =>
  z
    .number()
    .int()
    .min(1)
    .max(max)
    .default(fallback)
    .describe(`At most this many items (default ${fallback}).`);

const offset = z.number().int().min(0).default(0).describe('How many items to skip, for paging.');

const query = z
  .string()
  .min(1)
  .max(100)
  .describe('Text to look for; case-insensitive, matched against names, aliases and addresses.');

export const TOOLS: ToolDefinition[] = [
  defineTool({
    name: ToolName.ListStudies,
    description:
      'List the courses of study the user is enrolled in (one per degree programme and level, e.g. first and ' +
      'second cycle), with the average grade, ECTS earned and ECTS debt. Each has a `course_id` and `term` that ' +
      'get_grades takes, and a `course_id` that get_timetable takes. Start here.',
    kind: Kind.Read,
    input: z.object({}),
    async run({ client }) {
      const studies = await client.studies();
      return { count: studies.length, studies: studies.map(pickStudy) };
    },
  }),
  defineTool({
    name: ToolName.GetGrades,
    description:
      'Show the subjects and grades of one course of study: name, ECTS, final grade, grade date, teacher, ' +
      'semester, and per activity type (lecture, project, lab, seminar) the final grade, pass status and partial ' +
      'grades. `course_id` and `term_number` come from list_studies.',
    kind: Kind.Read,
    input: z.object({
      course_id: z.number().int().positive().describe('The `course_id` from list_studies.'),
      term_number: z
        .number()
        .int()
        .min(1)
        .describe('The `term` from list_studies (the semester number of the course of study).'),
    }),
    async run({ client }, { course_id, term_number }) {
      const subjects = await client.grades(course_id, term_number);
      return { count: subjects.length, subjects: subjects.map(pickGrade) };
    },
  }),
  defineTool({
    name: ToolName.ListTimetableCourses,
    description:
      'List the schedules the user may view (one per course of study), with their `course_id` for get_timetable.',
    kind: Kind.Read,
    input: z.object({}),
    async run({ client }) {
      const courses = await client.timetableCourses();
      return { count: courses.length, courses: courses.map(pickTimetableCourse) };
    },
  }),
  defineTool({
    name: ToolName.GetTimetable,
    description:
      'Show classes in a time range, nearest first: subject, kind (W lecture, C exercises, L lab, P project, ' +
      'S seminar), start and end (Unix seconds, and Warsaw time with its offset), room, building and teacher. ' +
      'Pass `from`/`to` as Unix seconds, or `from_date`/`to_date` as `YYYY-MM-DD` (Warsaw days); `year` and `sem` ' +
      'default from the range. `course_id` defaults to the first schedule from list_timetable_courses.',
    kind: Kind.Read,
    input: z
      .object({
        course_id: z
          .number()
          .int()
          .positive()
          .optional()
          .describe('The `course_id` from list_timetable_courses; defaults to the first schedule.'),
        from: unixSeconds('Start of the range').optional(),
        to: unixSeconds('End of the range').optional(),
        from_date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional()
          .describe('Start of the range as `YYYY-MM-DD` (Warsaw midnight); an alternative to `from`.'),
        to_date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional()
          .describe('End of the range as `YYYY-MM-DD` (Warsaw midnight); an alternative to `to`.'),
        year: z
          .number()
          .int()
          .min(2000)
          .max(2100)
          .optional()
          .describe('Academic year, e.g. 2026; defaults from the start of the range.'),
        sem: z.enum(['1', '2']).optional().describe('Semester: 1 winter, 2 summer; defaults from the start.'),
      })
      .refine((v) => v.from !== undefined || v.from_date !== undefined, {
        message: 'Give `from` (Unix seconds) or `from_date` (YYYY-MM-DD).',
      })
      .refine((v) => v.to !== undefined || v.to_date !== undefined, {
        message: 'Give `to` (Unix seconds) or `to_date` (YYYY-MM-DD).',
      }),
    async run({ client }, input) {
      const from = input.from ?? dayStart(input.from_date ?? '');
      const to = input.to ?? dayStart(input.to_date ?? '') + DAY_SECONDS - 1;
      // `from`/`to` are Unix seconds; the date form is read as Warsaw days, so the year and semester follow it.
      const courseId = input.course_id ?? (await client.timetableCourses())[0]?.id;
      if (courseId === undefined)
        return { count: 0, events: [], note: 'No schedule found for this account.' };
      // The academic year and semester follow the Warsaw calendar date of the range's start.
      const startDate = warsawIso(from);
      const year = input.year ?? Number(startDate.slice(0, 4));
      const month = Number(startDate.slice(5, 7));
      const sem = Number(input.sem ?? (month < 2 || month > 8 ? 2 : 1));
      const [events, employees] = await Promise.all([
        client.timetable(courseId, from, to, year, sem),
        client.employees(),
      ]);
      const teachers = new Map(
        employees.map((e) => [e.personNumber, `${e.title ?? ''} ${e.firstName} ${e.lastName}`.trim()]),
      );
      const ordered = sortedBy(events, (e) => Number(e.from_timestamp));
      return {
        course_id: courseId,
        count: ordered.length,
        events: ordered.map((e) => pickTimetableEvent(e, teachers.get(e.teacher_id))),
      };
    },
  }),
  defineTool({
    name: ToolName.ListDeansMessages,
    description:
      "List the user's dean's office and Moja PG messages, newest first: id, subject, sender, date and read " +
      'state. Read one in full with get_deans_message.',
    kind: Kind.Read,
    input: z.object({ limit: limit(100, 20), offset }),
    async run({ client }, { limit: take, offset: skip }) {
      const list = await client.messages(take, skip);
      const messages = sortedBy(list.data, (m) => -Number(m.timestamp));
      return { total: list.count, count: messages.length, messages: messages.map(pickMessage) };
    },
  }),
  defineTool({
    name: ToolName.GetDeansMessage,
    description:
      "Read one dean's office message in full: subject, sender, date and body. The `id` comes from " +
      'list_deans_messages. Reading it here does not mark it read in Moja PG.',
    kind: Kind.Read,
    input: z.object({
      id: z.number().int().positive().describe('The message `id` from list_deans_messages.'),
    }),
    async run({ client }, { id }) {
      return pickMessageDetail(await client.message(id));
    },
  }),
  defineTool({
    name: ToolName.ListMfaRequests,
    description:
      'List pending two-step verification (MFA) login requests waiting for the user to approve in the mPG app: ' +
      'the request token and the device that asked. Read-only: approving or dismissing them is not offered.',
    kind: Kind.Read,
    input: z.object({}),
    async run({ client }) {
      const request = await client.mfaRequests();
      if (request.error || !request.token) return { pending: 0, requests: [] };
      return {
        pending: 1,
        requests: [{ token: request.token, user_agent: request.userAgent ?? undefined }],
      };
    },
  }),
  defineTool({
    name: ToolName.GetNotificationSettings,
    description:
      "Show the user's mPG notification settings, per group (e.g. `grade`): whether it is allowed.",
    kind: Kind.Read,
    input: z.object({}),
    async run({ client }) {
      const settings = await client.notificationSettings();
      return {
        items: (Array.isArray(settings.items) ? settings.items : []).map((i) => ({
          group: i.groupName,
          allowed: i.isAllowed,
        })),
      };
    },
  }),
  defineTool({
    name: ToolName.ListNews,
    description:
      'List campus news articles (newest first): id, title, language, dates, author and a short summary. Read ' +
      'one in full with get_news_article.',
    kind: Kind.Read,
    input: z.object({
      query: query.optional().describe('Only articles whose title or summary contains this text.'),
      language: z.enum(['pl', 'en']).optional().describe('Only articles in this language.'),
      limit: limit(50, 10),
    }),
    async run({ client }, { query: text, language, limit: take }) {
      const items = await client.news();
      const filtered = items.filter(
        (n) =>
          (!language || n.language === language) &&
          (!text || `${n.title} ${n.subtitle ?? ''}`.toLowerCase().includes(text.toLowerCase())),
      );
      const ordered = sortedBy(filtered, (n) => -Date.parse(warsawIsoFromNaive(n.created_at)));
      return {
        total: ordered.length,
        count: Math.min(ordered.length, take),
        articles: ordered.slice(0, take).map(pickNews),
      };
    },
  }),
  defineTool({
    name: ToolName.GetNewsArticle,
    description:
      'Read one campus news article in full: title, dates, author and body (Markdown). `id` from list_news.',
    kind: Kind.Read,
    input: z.object({ id: z.number().int().positive().describe('The article `id` from list_news.') }),
    async run({ client }, { id }) {
      const items = await client.news();
      const item = items.find((n) => n.id === id);
      if (!item) return { error: `No news article with id ${id}. Use list_news to find one.` };
      return pickNewsArticle(item);
    },
  }),
  defineTool({
    name: ToolName.ListEvents,
    description:
      'List campus events in a date range, earliest first: id, title, start and end (Warsaw time with its ' +
      'offset), all-day flag, location and content. Omit the dates to list every upcoming event mPG returns.',
    kind: Kind.Read,
    input: z.object({
      from: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}/)
        .optional()
        .describe('Only events starting on or after this date (YYYY-MM-DD).'),
      to: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}/)
        .optional()
        .describe('Only events starting on or before this date (YYYY-MM-DD).'),
      language: z.enum(['pl', 'en']).optional().describe('Only events in this language.'),
      limit: limit(50, 20),
    }),
    async run({ client }, { from, to, language, limit: take }) {
      const events = await client.events();
      const filtered = events.filter(
        (e) =>
          (!language || e.lang === language) &&
          (!from || (e.start ?? '').slice(0, 10) >= from) &&
          (!to || (e.start ?? '').slice(0, 10) <= to),
      );
      const ordered = sortedBy(filtered, (e) => Date.parse(warsawIsoFromNaive(e.start)));
      return {
        total: ordered.length,
        count: Math.min(ordered.length, take),
        events: ordered.slice(0, take).map(pickEvent),
      };
    },
  }),
  defineTool({
    name: ToolName.ListBuildings,
    description:
      'List campus buildings: id, name, short alias (e.g. `GG`), number, address, coordinates and floor names. ' +
      'Use the id with list_rooms or find_route.',
    kind: Kind.Read,
    input: z.object({
      query: query
        .optional()
        .describe('Only buildings whose name, alias, number or address contains this text.'),
    }),
    async run({ client }, { query: text }) {
      const buildings = await client.buildings();
      const filtered = buildings.filter(
        (b) =>
          !text ||
          `${b.name} ${b.alias ?? ''} ${b.number ?? ''} ${b.address ?? ''}`
            .toLowerCase()
            .includes(text.toLowerCase()),
      );
      return { count: filtered.length, buildings: filtered.map(pickBuilding) };
    },
  }),
  defineTool({
    name: ToolName.ListRooms,
    description:
      'List rooms of one building (or all): id, name, building id, floor, type, capacity, area and whether it is ' +
      'a teaching room. `building_id` comes from list_buildings.',
    kind: Kind.Read,
    input: z.object({
      building_id: z
        .number()
        .int()
        .positive()
        .optional()
        .describe('Only rooms in this building (from list_buildings).'),
      didactic: z.boolean().optional().describe('Only teaching rooms (true) or only other rooms (false).'),
      limit: limit(200, 50),
    }),
    async run({ client }, { building_id, didactic, limit: take }) {
      const rooms = await client.rooms();
      const filtered = rooms.filter(
        (r) =>
          (!building_id || r.building_id === building_id) &&
          (didactic === undefined || r.is_didactic === didactic),
      );
      return {
        total: filtered.length,
        count: Math.min(filtered.length, take),
        rooms: filtered.slice(0, take).map(pickRoom),
      };
    },
  }),
  defineTool({
    name: ToolName.SearchRooms,
    description:
      'Find rooms by name, type or administrator: e.g. `AUD`, `laboratorium`, `sala konferencyjna`. Returns id, ' +
      'name, building id, floor, type and capacity. Use list_buildings to turn a building id into a name.',
    kind: Kind.Read,
    input: z.object({
      query: query.describe('Text in the room name, type or administrator.'),
      limit: limit(100, 30),
    }),
    async run({ client }, { query: text, limit: take }) {
      const rooms = await client.rooms();
      const needle = text.toLowerCase();
      const filtered = rooms.filter((r) =>
        `${r.name ?? ''} ${r.basic_use_type ?? ''} ${r.room_admin ?? ''}`.toLowerCase().includes(needle),
      );
      return {
        total: filtered.length,
        count: Math.min(filtered.length, take),
        rooms: filtered.slice(0, take).map(pickRoom),
      };
    },
  }),
  defineTool({
    name: ToolName.ListUnits,
    description:
      'List organisational units (faculties, departments, sections): id, parent id, name, symbol and English ' +
      'name. Use it to find the unit of a person from search_employees.',
    kind: Kind.Read,
    input: z.object({
      query: query.optional().describe('Only units whose name or symbol contains this text.'),
    }),
    async run({ client }, { query: text }) {
      const units = await client.units();
      const filtered = units.filter(
        (u) =>
          !text ||
          `${u.name} ${u.engName ?? ''} ${u.symbol ?? ''}`.toLowerCase().includes(text.toLowerCase()),
      );
      return { count: filtered.length, units: filtered.map(pickUnit) };
    },
  }),
  defineTool({
    name: ToolName.SearchEmployees,
    description:
      'Search the university staff directory by name, e-mail or unit: returns person number, name, e-mail, ' +
      'position, phone, website and affiliations (unit, position, room). Use get_employee for one person.',
    kind: Kind.Read,
    input: z.object({
      query: query.describe("Text in a person's name, e-mail, position or unit."),
      limit: limit(50, 20),
    }),
    async run({ client }, { query: text, limit: take }) {
      const employees = await client.employees();
      const needle = text.toLowerCase();
      const filtered = employees.filter((e) => {
        const units = (e.affiliation ?? []).map((a) => `${a.unit ?? ''} ${a.hiringUnit ?? ''}`).join(' ');
        return `${e.firstName ?? ''} ${e.lastName ?? ''} ${e.title ?? ''} ${e.email ?? ''} ${e.preferred_position ?? ''} ${units}`
          .toLowerCase()
          .includes(needle);
      });
      return {
        total: filtered.length,
        count: Math.min(filtered.length, take),
        employees: filtered.slice(0, take).map(pickEmployee),
      };
    },
  }),
  defineTool({
    name: ToolName.GetEmployee,
    description:
      'Show one staff member in full: name, e-mail, position, phone, website, affiliations and biography. ' +
      '`person_number` comes from search_employees.',
    kind: Kind.Read,
    input: z.object({
      person_number: z.number().int().positive().describe('The `person_number` from search_employees.'),
    }),
    async run({ client }, { person_number }) {
      const employees = await client.employees();
      const employee = employees.find((e) => e.personNumber === person_number);
      if (!employee)
        return { error: `No employee with person number ${person_number}. Use search_employees.` };
      return {
        ...pickEmployee(employee),
        biography: employee.biography_note ?? undefined,
        message: employee.message ?? undefined,
      };
    },
  }),
  defineTool({
    name: ToolName.FindRoute,
    description:
      'Find a walking route inside the campus between two rooms: the buildings and rooms to start and end at ' +
      '(ids from list_rooms), returning the path of points (x, y, id) per building and floor.',
    kind: Kind.Read,
    input: z.object({
      from_building: z
        .number()
        .int()
        .positive()
        .describe('Building id of the start room (from list_buildings).'),
      from_room: z.number().int().positive().describe('Room id to start at (from list_rooms).'),
      to_building: z.number().int().positive().describe('Building id of the end room.'),
      to_room: z.number().int().positive().describe('Room id to end at.'),
    }),
    async run({ client }, { from_building, from_room, to_building, to_room }) {
      const routes = await client.navigate(from_building, from_room, to_building, to_room);
      return { count: routes.length, routes };
    },
  }),
  defineTool({
    name: ToolName.GetLinks,
    description:
      'Show the useful links mPG keeps: the ECTS study-offer page per faculty, and the freshman guide in Polish ' +
      'and English.',
    kind: Kind.Read,
    input: z.object({}),
    async run({ client }) {
      const [offer, guide] = await Promise.all([client.offerLinks(), client.guideLinks()]);
      return { offer, guide };
    },
  }),
];
