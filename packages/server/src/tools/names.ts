/** Identifies an MCP tool. These are the names agents see. */
export const ToolName = {
  ListStudies: 'list_studies',
  GetGrades: 'get_grades',
  ListTimetableCourses: 'list_timetable_courses',
  GetTimetable: 'get_timetable',
  ListDeansMessages: 'list_deans_messages',
  GetDeansMessage: 'get_deans_message',
  ListMfaRequests: 'list_mfa_requests',
  GetNotificationSettings: 'get_notification_settings',
  ListNews: 'list_news',
  GetNewsArticle: 'get_news_article',
  ListEvents: 'list_events',
  ListBuildings: 'list_buildings',
  ListRooms: 'list_rooms',
  SearchRooms: 'search_rooms',
  ListUnits: 'list_units',
  SearchEmployees: 'search_employees',
  GetEmployee: 'get_employee',
  FindRoute: 'find_route',
  GetLinks: 'get_links',
} as const;
export type ToolName = (typeof ToolName)[keyof typeof ToolName];
