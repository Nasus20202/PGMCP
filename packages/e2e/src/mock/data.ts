/** The mock mPG API's data: one student (alice), her grades, timetable, messages, and the public campus data. */

export const API_URL = 'https://mobile.pg.edu.pl/api/';
/** A second API base URL, which callers may select when the Worker allows it. */
export const OTHER_API_URL = 'https://api.other.example.org/api/';

export const APP_SECRET = 'd6df90ac72c37f197f731601ee68090be46c279d8cefb795c4dad47919d59ff4';

export interface MockDevice {
  clientId: string;
  clientSecret: string;
  /** The user id the device is paired to. */
  userId: string;
  device: string;
}

export const ALICE_DEVICE: MockDevice = {
  clientId: 'alice-client-id',
  clientSecret: 'alice-client-secret',
  userId: '1409499',
  device: 'pg-mcp-test',
};

export const BOB_DEVICE: MockDevice = {
  clientId: 'bob-client-id',
  clientSecret: 'bob-client-secret',
  userId: '1500000',
  device: 'bob-laptop',
};

export const ALICE_CREDENTIAL = encodeCredential(ALICE_DEVICE);
export const BOB_CREDENTIAL = encodeCredential(BOB_DEVICE);

/** The pairing link the QR code carries, for alice. */
export const ALICE_PAIRING_LINK = 'mojapg://?n=1409499,bKf3UgYhedEUS4FC5PWZ4GAfGZEEERZbDZ7IR+JcNdE=';

function encodeCredential(device: MockDevice): string {
  const json = JSON.stringify({ clientId: device.clientId, clientSecret: device.clientSecret });
  const bytes = new TextEncoder().encode(json);
  return `pgc1.${btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')}`;
}

/** The mPG API's answer to the signed POST for each endpoint, per user. */
export const DATA = {
  studies: [
    {
      studentOnCourseId: 468585,
      name: 'Kierunek: Informatyka (WETI), II stopnia, stacjonarne, 2025/2026 - letni (obecnie sem. 2) - Aktywny',
      averageGrade: '4,767',
      debtEcts: 0,
      overallEcts: 30,
      term: 2,
    },
    {
      studentOnCourseId: 410643,
      name: 'Kierunek: Informatyka (WETI), I stopnia - inżynierskie, stacjonarne, 2022/2023 - zimowy - Absolwent',
      averageGrade: '4,628',
      debtEcts: 0,
      overallEcts: 218,
      term: 7,
    },
  ],
  subjects: [
    {
      studentOnSubjectId: 9910168,
      name: 'Elementy bioinformatyki (E:40682W0)',
      ects: '2',
      grade: '5',
      gradeDate: '2026-02-01',
      teacher: 'dr inż. Krzysztof Pastuszak',
      acceptedGrade: true,
      active: false,
      semester: '2025/2026 - letni',
      classes: [
        {
          type: 'Wykład',
          typeEn: 'Lecture',
          teacher: 'dr inż. Krzysztof Pastuszak',
          gradeFinale: '5',
          passed: true,
          partialGrades: [],
        },
        {
          type: 'Projekt',
          typeEn: 'Project',
          teacher: 'dr hab. inż. Joanna Raczek',
          gradeFinale: '5',
          passed: true,
          partialGrades: [],
        },
      ],
    },
    {
      studentOnSubjectId: 9910136,
      name: 'Język angielski II (E:40017C0)',
      ects: '2',
      grade: '',
      gradeDate: null,
      teacher: 'mgr Joanna Pawlak-Mikuć',
      acceptedGrade: false,
      active: true,
      semester: '2025/2026 - letni',
      classes: [
        {
          type: 'Ćwiczenia',
          typeEn: 'Classes',
          teacher: 'mgr Karolina Mazurowska',
          gradeFinale: null,
          passed: null,
          partialGrades: [],
        },
      ],
    },
  ],
  timetableCourses: [
    {
      id: 15450,
      name: 'Informatyka',
      study_level: 'II stopnia',
      study_kind: 'stacjonarne',
      department: 'WETI',
      semesters: [],
    },
    {
      id: 17828,
      name: 'Technologie geoinformatyczne i mobilne',
      study_level: 'II stopnia',
      study_kind: 'stacjonarne',
      department: 'WETI',
      semesters: [],
    },
  ],
  timetable: [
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
    {
      id: 264593,
      subject_id: 383583,
      subject_name: 'Modelowanie i symulacja systemów',
      class_kind: 'W',
      from_timestamp: '1797850800',
      to_timestamp: '1797858000',
      room_id: 938,
      room_name: 'NE Aud1L',
      building_alias: 'WETI B',
      teacher_id: 21694,
      groups: null,
      groups_names: null,
      courses_names: null,
      courses_aliases: null,
    },
  ],
  messages: [
    {
      id: 7342552,
      subject: 'Życzenia świąteczne',
      from: 'Moja PG',
      timestamp: '1797857901',
      read: false,
      summary: null,
    },
    {
      id: 7326268,
      subject: 'Stypendium Województwa Pomorskiego',
      from: 'Moja PG',
      timestamp: '1797415747',
      read: false,
      summary: null,
    },
    {
      id: 7314578,
      subject: 'Godziny rektorskie w dniu 16 grudnia 2026 r.',
      from: 'Moja PG',
      timestamp: '1797319216',
      read: true,
      summary: null,
    },
  ],
  messageDetail: {
    id: 7342552,
    subject: 'Życzenia świąteczne',
    from: 'Moja PG',
    body: 'Drodzy Studenci!\n\nZ okazji nadchodzących Świąt Bożego Narodzenia życzę Wam dużo zdrowia i spokoju.\n\nmgr Magda Masloch',
    timestamp: '1797857901',
    read: false,
  },
  mfa: { error: 'no mfa request' },
  notificationSettings: { items: [{ groupName: 'grade', isAllowed: true }] },
  news: [
    {
      id: 5009,
      created_at: '2026-12-21 09:11:23',
      modified_at: '2026-12-21 09:26:20',
      language: 'pl',
      title: '[PG w mediach] Pierwszy e-dyplom i osobowość roku Politechniki Gdańskiej',
      subtitle:
        '<p>W dniach 14–20 grudnia w mediach ukazało się ponad 600 wzmianek o Politechnice Gdańskiej.</p>',
      body: '<p>17 grudnia podpisano pierwszy e-dyplom.</p>',
      author: 'Redakcja',
      image: null,
      image_small: null,
    },
    {
      id: 5008,
      created_at: '2026-12-19 08:00:00',
      modified_at: '2026-12-19 08:00:00',
      language: 'en',
      title: 'Gdańsk Tech in the media',
      subtitle: '<p>Over 600 mentions in one week.</p>',
      body: '<p>First e-diploma signed.</p>',
      author: null,
      image: null,
      image_small: null,
    },
  ],
  events: [
    {
      id: 5008,
      allDay: false,
      start: '2027-01-13 00:00:00',
      end: '2027-01-13 23:59:00',
      title: 'Gala Rankingu Liceów i Techników Perspektywy 2027',
      color: '#052f52',
      content: '<p>Gala rankingu.</p>',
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
      title: 'Open day',
      color: '#052f52',
      content: '<p>Open day.</p>',
      location: null,
      locationUrl: null,
      image: null,
      lang: 'en',
    },
  ],
  buildings: [
    {
      id: 1,
      name: 'Gmach Główny',
      alias: 'GG',
      number: '1',
      address: 'Gdańsk ul. G. Narutowicza 11/12',
      lat: '54.3716273',
      lon: '18.6193103',
      x: 3503,
      y: 3300,
      floors: [
        { id: 0, name: '0', url: 'http://campus.pg.gda.pl/media/blueprints/full/1/0.png' },
        { id: 1, name: '1', url: 'http://campus.pg.gda.pl/media/blueprints/full/1/1.png' },
      ],
      initial_floor: 0,
    },
    {
      id: 2,
      name: 'WETI B',
      alias: 'EB',
      number: '2',
      address: 'Gdańsk ul. G. Narutowicza 11/12',
      lat: '54.372',
      lon: '18.62',
      x: 100,
      y: 200,
      floors: [{ id: 0, name: '0', url: 'http://campus.pg.gda.pl/media/blueprints/full/2/0.png' }],
      initial_floor: 0,
    },
  ],
  rooms: [
    {
      id: 938,
      name: 'NE Aud1L',
      building_id: 2,
      floor_id: 0,
      square_footage: 180.5,
      max_persons: 200,
      basic_use_type: 'Audytorium',
      room_admin: 'WETI',
      x: 1,
      y: 2,
      is_didactic: true,
    },
    {
      id: 939,
      name: 'NE 104',
      building_id: 2,
      floor_id: 0,
      square_footage: 60,
      max_persons: 30,
      basic_use_type: 'Sala dydaktyczna',
      room_admin: 'WETI',
      x: 3,
      y: 4,
      is_didactic: true,
    },
    {
      id: 2218,
      name: '0',
      building_id: 48,
      floor_id: 1,
      square_footage: 74.8,
      max_persons: 60,
      basic_use_type: 'Sala konferencyjna',
      room_admin: 'Centrum Sportu Akademickiego PG',
      x: 5,
      y: 6,
      is_didactic: false,
    },
  ],
  units: [
    {
      id: 1,
      parent_id: null,
      name: 'Wydział Elektroniki, Telekomunikacji i Informatyki',
      symbol: 'WETI',
      engName: 'Faculty of Electronics, Telecommunications and Informatics',
    },
    {
      id: 25,
      parent_id: 1,
      name: 'Katedra Algorytmów i Modelowania Systemów',
      symbol: 'KAMS',
      engName: 'Department of Algorithms and System Modeling',
    },
  ],
  employees: [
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
          unit: 'Katedra Algorytmów i Modelowania Systemów',
          unitId: 25,
          phone: '+48 58 348 61 30',
          room: 'NE 104',
          kind: 'Stanowisko',
          hiringUnit: 'WETI',
        },
      ],
      biography_note: 'Zajmuje się algorytmami grafowymi.',
      message: null,
      photo_url: null,
      website_url: 'https://pg.edu.pl/pracownicy/dorota-abdul-samad',
    },
    {
      personNumber: 21694,
      firstName: 'Piotr',
      lastName: 'Kowalczyk',
      title: 'dr inż.',
      email: 'piotr.kowalczyk@pg.edu.pl',
      preferred_position: 'Adiunkt',
      preferred_phone: null,
      affiliation: [
        {
          position: 'Adiunkt',
          unit: 'Katedra Algorytmów i Modelowania Systemów',
          unitId: 25,
          phone: null,
          room: 'NE 104',
          kind: 'Stanowisko',
          hiringUnit: 'WETI',
        },
      ],
      biography_note: null,
      message: null,
      photo_url: null,
      website_url: null,
    },
    {
      personNumber: 3069,
      firstName: 'Krzysztof',
      lastName: 'Nowicki',
      title: 'dr inż.',
      email: 'krzysztof.nowicki@pg.edu.pl',
      preferred_position: 'Adiunkt',
      preferred_phone: null,
      affiliation: [
        {
          position: 'Adiunkt',
          unit: 'Katedra Systemów Decyzyjnych i Robotyki',
          unitId: 7,
          phone: null,
          room: 'NE 104',
          kind: 'Stanowisko',
          hiringUnit: 'WETI',
        },
      ],
      biography_note: null,
      message: null,
      photo_url: null,
      website_url: null,
    },
  ],
  navigate: [
    {
      outside: [],
      inside: {
        building_id: '2',
        floor: '0',
        path: [
          { x: '1', y: '2', id: 'building_2_0_1' },
          { x: '3', y: '4', id: 'building_2_0_0' },
        ],
      },
    },
  ],
  offer: [
    { depName: 'w_arch', link: 'https://ects.pg.edu.pl/pl/faculties/WA' },
    { depName: 'w_eti', link: 'https://ects.pg.edu.pl/pl/faculties/WETI' },
  ],
  guide: { pl: 'https://pg.edu.pl/samodzielnik', en: 'https://pg.edu.pl/en/admission' },
};
