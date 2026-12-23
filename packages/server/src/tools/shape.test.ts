import { describe, expect, it } from 'vitest';

import {
  pickBuilding,
  pickEmployee,
  pickEvent,
  pickGrade,
  pickMessage,
  pickMessageDetail,
  pickNews,
  pickRoom,
  pickStudy,
  pickUnit,
} from './shape.ts';

describe('shape', () => {
  it('survives records the API sends with null lists (e.g. an old semester)', () => {
    const grade = pickGrade({
      studentOnSubjectId: 1,
      name: 'X',
      ects: '2',
      grade: '5',
      gradeDate: null,
      teacher: 'T',
      acceptedGrade: true,
      active: false,
      semester: 'S',
      classes: null,
    });
    expect(grade).toMatchObject({ subject_id: 1, classes: [] });
    expect(
      pickEmployee({
        personNumber: 1,
        firstName: 'A',
        lastName: 'B',
        title: null,
        email: null,
        preferred_position: null,
        preferred_phone: null,
        affiliation: null,
        biography_note: null,
        message: null,
        photo_url: null,
        website_url: null,
      }),
    ).toMatchObject({ affiliations: [] });
  });

  it('renders null HTML fields as empty text', () => {
    expect(
      pickNews({
        id: 1,
        created_at: 'a',
        modified_at: 'b',
        language: 'pl',
        title: 'T',
        subtitle: null,
        body: null as never,
        author: null,
        image: null,
        image_small: null,
      }),
    ).toMatchObject({ summary: '' });
    expect(
      pickEvent({
        id: 1,
        allDay: false,
        start: '2027-01-01 00:00:00',
        end: '2027-01-01 23:59:00',
        title: 'T',
        color: '#fff',
        content: null,
        location: null,
        locationUrl: null,
        image: null,
        lang: 'pl',
      }),
    ).toMatchObject({ content: '' });
    expect(
      pickBuilding({
        id: 1,
        name: 'N',
        alias: 'A',
        number: '1',
        address: 'Ad',
        lat: '54.1',
        lon: '18.6',
        x: 1,
        y: 2,
        floors: null,
        initial_floor: 0,
      }),
    ).toMatchObject({ floors: [] });
  });

  it('keeps plain-text message bodies as they are and converts HTML ones', () => {
    const base = { id: 1, subject: 'S', from: 'F', timestamp: '0', read: false };
    expect(pickMessageDetail({ ...base, body: 'Line one\n\nLine two' })).toMatchObject({
      body: 'Line one\n\nLine two',
    });
    expect(pickMessageDetail({ ...base, body: '<p>One</p><p>Two</p>' })).toMatchObject({
      body: 'One\n\nTwo',
    });
  });

  it('omits empty optional fields of a grade', () => {
    expect(
      pickGrade({
        studentOnSubjectId: 1,
        name: 'X',
        ects: '2',
        grade: '',
        gradeDate: null,
        teacher: 'T',
        acceptedGrade: false,
        active: true,
        semester: 'S',
        classes: [
          { type: 'W', typeEn: 'L', teacher: 'T', gradeFinale: null, passed: null, partialGrades: [] },
        ],
      }),
    ).toEqual({
      subject_id: 1,
      name: 'X',
      ects: '2',
      teacher: 'T',
      accepted: false,
      active: true,
      semester: 'S',
      classes: [{ type: 'W', type_en: 'L', teacher: 'T' }],
    });
  });

  it('keeps partial grades when there are some', () => {
    const picked = pickGrade({
      studentOnSubjectId: 1,
      name: 'X',
      ects: '2',
      grade: '5',
      gradeDate: '2026-01-01',
      teacher: 'T',
      acceptedGrade: true,
      active: false,
      semester: 'S',
      classes: [
        {
          type: 'P',
          typeEn: 'Project',
          teacher: 'T',
          gradeFinale: '5',
          passed: true,
          partialGrades: [{ grade: '4' }],
        },
      ],
    });
    expect((picked.classes as Record<string, unknown>[])[0]).toMatchObject({
      partial_grades: [{ grade: '4' }],
    });
  });

  it('picks a study, a message and news', () => {
    expect(
      pickStudy({ studentOnCourseId: 1, name: 'N', averageGrade: '4', debtEcts: 1, overallEcts: 2, term: 3 }),
    ).toEqual({
      course_id: 1,
      name: 'N',
      average_grade: '4',
      term: 3,
      ects: 2,
      ects_debt: 1,
    });
    expect(
      pickMessage({ id: 1, subject: 'S', from: 'F', timestamp: '0', read: false, summary: null }),
    ).toMatchObject({
      id: 1,
      timestamp: 0,
      date: '1970-01-01T01:00:00+01:00',
    });
    expect(
      pickNews({
        id: 1,
        created_at: 'a',
        modified_at: 'b',
        language: 'pl',
        title: 'T',
        subtitle: 's',
        body: 'b',
        author: null,
        image: null,
        image_small: null,
      }),
    ).toEqual({
      id: 1,
      title: 'T',
      language: 'pl',
      created_at: 'a',
      modified_at: 'b',
      summary: 's',
    });
  });

  it('picks events, buildings, rooms, units and employees', () => {
    expect(
      pickEvent({
        id: 1,
        allDay: true,
        start: 's',
        end: 'e',
        title: 'T',
        color: '#fff',
        content: 'c',
        location: null,
        locationUrl: null,
        image: null,
        lang: 'pl',
      }),
    ).toEqual({
      id: 1,
      title: 'T',
      start: 's',
      end: 'e',
      all_day: true,
      language: 'pl',
      content: 'c',
    });
    expect(
      pickBuilding({
        id: 1,
        name: 'N',
        alias: 'A',
        number: '1',
        address: 'Ad',
        lat: '54.1',
        lon: '18.6',
        x: 1,
        y: 2,
        floors: [{ id: 0, name: '0', url: 'u' }],
        initial_floor: 0,
      }),
    ).toMatchObject({
      lat: 54.1,
      lon: 18.6,
      floors: ['0'],
    });
    expect(
      pickRoom({
        id: 1,
        name: 'R',
        building_id: 2,
        floor_id: 1,
        square_footage: 10,
        max_persons: 20,
        basic_use_type: null,
        room_admin: null,
        x: 0,
        y: 0,
        is_didactic: false,
      }),
    ).toEqual({
      id: 1,
      name: 'R',
      building_id: 2,
      floor: 1,
      capacity: 20,
      area_m2: 10,
      didactic: false,
    });
    expect(pickUnit({ id: 1, parent_id: null, name: 'U', symbol: 'S', engName: null })).toEqual({
      id: 1,
      name: 'U',
      symbol: 'S',
    });
    expect(
      pickEmployee({
        personNumber: 1,
        firstName: 'A',
        lastName: 'B',
        title: null,
        email: null,
        preferred_position: null,
        preferred_phone: null,
        affiliation: null,
        biography_note: null,
        message: null,
        photo_url: null,
        website_url: null,
      }),
    ).toEqual({ person_number: 1, name: 'A B', affiliations: [] });
  });
});
