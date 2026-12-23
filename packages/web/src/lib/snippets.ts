import { type SnippetConfig } from '@mcp-commons/web/lib/snippets.ts';

/** What the setup page tells an agent to do, and the headers that carry the mPG credential and API. */
export const snippetConfig: SnippetConfig = {
  name: 'mojapg',
  authHeader: 'Authorization',
  apiHeader: 'X-PG-API-URL',
  credentialEnvVar: 'PG_MCP_CREDENTIAL',
  purpose: "Moja PG (mPG) MCP server so you can read my grades, timetable and dean's office messages",
  checkTool: 'list_studies',
  credentialWord: 'credential',
  apiWord: 'mPG API',
  signInCredential: 'mPG credential',
};
