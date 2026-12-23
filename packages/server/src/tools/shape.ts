import { htmlToMarkdown } from '../html/html-markdown.ts';
import type {
  CampusBuilding,
  CampusEmployee,
  CampusRoom,
  CampusUnit,
  GradeSubject,
  MessageDetail,
  MessageSummary,
  NewsEvent,
  NewsItem,
  StudyCourse,
  TimetableCourse,
  TimetableEvent,
} from '../mpg/types.ts';

/** A course of study with its averages and ECTS totals. */
export function pickStudy(course: StudyCourse): Record<string, unknown> {
  return {
    course_id: course.studentOnCourseId,
    name: course.name,
    average_grade: course.averageGrade,
    term: course.term,
    ects: course.overallEcts,
    ects_debt: course.debtEcts,
  };
}

/** One subject with its grade and per-activity-type details. */
export function pickGrade(subject: GradeSubject): Record<string, unknown> {
  return {
    subject_id: subject.studentOnSubjectId,
    name: subject.name,
    ects: subject.ects,
    grade: subject.grade || undefined,
    grade_date: subject.gradeDate ?? undefined,
    teacher: subject.teacher,
    accepted: subject.acceptedGrade,
    active: subject.active,
    semester: subject.semester,
    classes: list(subject.classes).map((c) => ({
      type: c.type,
      type_en: c.typeEn,
      teacher: c.teacher,
      final_grade: c.gradeFinale ?? undefined,
      passed: c.passed ?? undefined,
      partial_grades: list(c.partialGrades).length > 0 ? c.partialGrades : undefined,
    })),
  };
}

/** A schedule the user may view. */
export function pickTimetableCourse(course: TimetableCourse): Record<string, unknown> {
  return {
    course_id: course.id,
    name: course.name,
    study_level: course.study_level,
    study_kind: course.study_kind,
    department: course.department,
  };
}

/** One class in the timetable, with times as Unix seconds and an ISO rendering. */
export function pickTimetableEvent(event: TimetableEvent, teacher?: string): Record<string, unknown> {
  const from = Number(event.from_timestamp);
  const to = Number(event.to_timestamp);
  return {
    id: event.id,
    subject: event.subject_name,
    kind: event.class_kind,
    from: from,
    to: to,
    from_iso: isoOf(from),
    to_iso: isoOf(to),
    room: event.room_name,
    building: event.building_alias,
    teacher: teacher ?? undefined,
    teacher_id: event.teacher_id,
    groups: event.groups ?? undefined,
  };
}

const isoOf = (unixSeconds: number): string => new Date(unixSeconds * 1000).toISOString();

/** A field the API sends as a list, or as null/undefined for some records (e.g. an old semester's subjects). */
const list = <T>(value: T[] | null | undefined): T[] => (Array.isArray(value) ? value : []);

/** A message in the list. */
export function pickMessage(message: MessageSummary): Record<string, unknown> {
  return {
    id: message.id,
    subject: message.subject,
    from: message.from,
    timestamp: Number(message.timestamp),
    date: isoOf(Number(message.timestamp)),
    read: message.read,
    summary: message.summary ? htmlToMarkdown(message.summary) : undefined,
  };
}

/** A message read in full. */
export function pickMessageDetail(message: MessageDetail): Record<string, unknown> {
  return {
    id: message.id,
    subject: message.subject,
    from: message.from,
    timestamp: Number(message.timestamp),
    date: isoOf(Number(message.timestamp)),
    read: message.read,
    body: message.body,
  };
}

export function pickNews(item: NewsItem): Record<string, unknown> {
  return {
    id: item.id,
    title: item.title,
    language: item.language,
    created_at: item.created_at,
    modified_at: item.modified_at,
    author: item.author ?? undefined,
    summary: htmlToMarkdown(item.subtitle ?? ''),
  };
}

export function pickNewsArticle(item: NewsItem): Record<string, unknown> {
  return { ...pickNews(item), body: htmlToMarkdown(item.body ?? '') };
}

export function pickEvent(event: NewsEvent): Record<string, unknown> {
  return {
    id: event.id,
    title: event.title,
    start: event.start,
    end: event.end,
    all_day: event.allDay,
    location: event.location ?? undefined,
    location_url: event.locationUrl ?? undefined,
    language: event.lang,
    content: htmlToMarkdown(event.content ?? ''),
  };
}

export function pickBuilding(building: CampusBuilding): Record<string, unknown> {
  return {
    id: building.id,
    name: building.name,
    alias: building.alias,
    number: building.number,
    address: building.address,
    lat: Number(building.lat),
    lon: Number(building.lon),
    floors: list(building.floors).map((f) => f.name),
    initial_floor: building.initial_floor,
  };
}

export function pickRoom(room: CampusRoom): Record<string, unknown> {
  return {
    id: room.id,
    name: room.name,
    building_id: room.building_id,
    floor: room.floor_id,
    type: room.basic_use_type ?? undefined,
    capacity: room.max_persons,
    area_m2: room.square_footage,
    didactic: room.is_didactic,
    admin: room.room_admin ?? undefined,
  };
}

export function pickUnit(unit: CampusUnit): Record<string, unknown> {
  return {
    id: unit.id,
    parent_id: unit.parent_id ?? undefined,
    name: unit.name,
    symbol: unit.symbol,
    english_name: unit.engName ?? undefined,
  };
}

export function pickEmployee(employee: CampusEmployee): Record<string, unknown> {
  return {
    person_number: employee.personNumber,
    name: [employee.title, employee.firstName, employee.lastName].filter(Boolean).join(' '),
    email: employee.email ?? undefined,
    position: employee.preferred_position ?? undefined,
    phone: employee.preferred_phone ?? undefined,
    website: employee.website_url ?? undefined,
    affiliations: list(employee.affiliation).map((a) => ({
      unit: a.unit ?? undefined,
      position: a.position ?? undefined,
      room: a.room ?? undefined,
      phone: a.phone ?? undefined,
      kind: a.kind ?? undefined,
      hiring_unit: a.hiringUnit ?? undefined,
    })),
  };
}
