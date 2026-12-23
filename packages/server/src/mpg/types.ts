/** The mPG API's shapes, as the app consumes them. Only the fields the tools use. */

export interface StudyCourse {
  studentOnCourseId: number;
  name: string;
  averageGrade: string;
  debtEcts: number;
  overallEcts: number;
  term: number;
}

export interface GradeClass {
  type: string;
  typeEn: string;
  teacher: string;
  gradeFinale: string | null;
  passed: boolean | null;
  partialGrades: unknown[] | null;
}

export interface GradeSubject {
  studentOnSubjectId: number;
  name: string;
  ects: string;
  grade: string;
  gradeDate: string | null;
  teacher: string;
  acceptedGrade: boolean;
  active: boolean;
  semester: string;
  classes: GradeClass[] | null;
}

export interface TimetableCourse {
  id: number;
  name: string;
  study_level: string;
  study_kind: string;
  department: string;
  semesters: unknown[];
}

export interface TimetableEvent {
  id: number;
  subject_id: number;
  subject_name: string;
  class_kind: string;
  from_timestamp: string;
  to_timestamp: string;
  room_id: number;
  room_name: string;
  building_alias: string;
  teacher_id: number;
  groups: unknown;
  groups_names: unknown;
  courses_names: unknown;
  courses_aliases: unknown;
}

export interface MessageSummary {
  id: number;
  subject: string;
  from: string;
  timestamp: string;
  read: boolean;
  summary: string | null;
}

export interface MessageList {
  count: number;
  data: MessageSummary[];
}

export interface MessageDetail {
  id: number;
  subject: string;
  from: string;
  body: string;
  timestamp: string;
  read: boolean;
}

export interface MfaRequest {
  token?: string;
  userAgent?: string;
  error?: string;
}

export interface NotificationSetting {
  groupName: string;
  isAllowed: boolean;
}

export interface NotificationSettings {
  items?: NotificationSetting[] | null;
}

export interface NewsItem {
  id: number;
  created_at: string;
  modified_at: string;
  language: string;
  title: string;
  subtitle: string | null;
  body: string;
  author: string | null;
  image: string | null;
  image_small: string | null;
}

export interface NewsEvent {
  id: number;
  allDay: boolean;
  start: string;
  end: string;
  title: string;
  color: string;
  content: string | null;
  location: string | null;
  locationUrl: string | null;
  image: string | null;
  lang: string;
}

export interface CampusFloor {
  id: number;
  name: string;
  url: string;
}

export interface CampusBuilding {
  id: number;
  name: string;
  alias: string;
  number: string;
  address: string;
  lat: string;
  lon: string;
  x: number;
  y: number;
  floors: CampusFloor[] | null;
  initial_floor: number;
}

export interface CampusRoom {
  id: number;
  name: string;
  building_id: number;
  floor_id: number;
  square_footage: number;
  max_persons: number;
  basic_use_type: string | null;
  room_admin: string | null;
  x: number;
  y: number;
  is_didactic: boolean;
}

export interface CampusUnit {
  id: number;
  parent_id: number | null;
  name: string;
  symbol: string;
  engName: string | null;
}

export interface CampusAffiliation {
  position: string | null;
  unit: string | null;
  unitId: number | null;
  phone: string | null;
  room: string | null;
  kind: string | null;
  hiringUnit: string | null;
}

export interface CampusEmployee {
  personNumber: number;
  firstName: string;
  lastName: string;
  title: string | null;
  email: string | null;
  preferred_position: string | null;
  preferred_phone: string | null;
  affiliation: CampusAffiliation[] | null;
  biography_note: string | null;
  message: string | null;
  photo_url: string | null;
  website_url: string | null;
}

export interface CampusRoute {
  outside: unknown[];
  inside: { building_id: string; floor: string; path: { x: string; y: string; id: string }[] };
}

export interface LinkOffer {
  depName: string;
  link: string;
}

export interface GuideLinks {
  pl: string;
  en: string;
}
