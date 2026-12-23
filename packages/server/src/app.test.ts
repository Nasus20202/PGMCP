import { describe, expect, it } from 'vitest';

import {
  callTool,
  MCP_HEADERS,
  readReply,
  resultJson,
  rpc,
  setup,
  USER_CREDENTIAL,
} from './app-test-utils.ts';
import { ToolName } from './tools/names.ts';

const login = (call: { url: URL }) => {
  if (call.url.pathname.endsWith('initlogin')) return { sess: 's', timestamp: '1' };
  if (call.url.pathname.endsWith('login')) return { access_token: 'token' };
  return undefined;
};

describe('/mcp authentication', () => {
  it('rejects requests without a credential', async () => {
    const { app } = setup();
    const res = await readReply(
      await app.request('/mcp', { method: 'POST', headers: MCP_HEADERS, body: '{}' }),
    );
    expect(res.status).toBe(401);
    expect(res.headers.get('WWW-Authenticate')).toBe('Bearer realm="pg-mcp"');
    expect(res.body.error).toMatch(/Missing mPG credential/);
  });

  it('rejects something that is not a credential', async () => {
    const { app } = setup();
    const res = await callTool(app, ToolName.ListStudies, {}, { Authorization: 'Bearer not-a-credential' });
    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/not an mPG credential/);
  });

  it('accepts X-PG-Token as an alternative', async () => {
    const { app, api } = setup((call) => login(call) ?? []);
    const res = await callTool(
      app,
      ToolName.ListStudies,
      {},
      { Authorization: '', 'X-PG-Token': USER_CREDENTIAL },
    );
    expect(res.status).toBe(200);
    expect(api.calls.some((c) => c.url.pathname.endsWith('grades/student/courses'))).toBe(true);
  });

  it('rejects an API the policy does not allow, without contacting it', async () => {
    const { app, api } = setup();
    const res = await callTool(app, ToolName.ListStudies, {}, { 'X-PG-API-URL': 'https://evil.example.org' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/not allowed/);
    expect(api.calls).toHaveLength(0);
  });
});

describe('/mcp tools', () => {
  it('lists every tool, all read-only', async () => {
    const { app } = setup();
    const { body } = await rpc(app, 'tools/list');
    const tools = body.result?.tools ?? [];
    expect(tools.map((t) => t.name).sort()).toEqual(Object.values(ToolName).sort());
    for (const tool of tools)
      expect(tool.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
  });

  it('tells the model how the tools fit together', async () => {
    const { app } = setup();
    const { body } = await rpc(app, 'initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'test', version: '1' },
    });
    expect(body.result?.instructions).toMatch(/list_studies/);
  });

  it('runs list_studies against the fake API', async () => {
    const { app } = setup((call) => {
      if (call.url.pathname.endsWith('grades/student/courses')) {
        return [
          {
            studentOnCourseId: 1,
            name: 'Informatyka',
            averageGrade: '4,7',
            debtEcts: 0,
            overallEcts: 30,
            term: 2,
          },
        ];
      }
      return login(call) ?? {};
    });
    const reply = await callTool(app, ToolName.ListStudies);
    expect(resultJson(reply)).toEqual({
      total: 1,
      count: 1,
      studies: [{ course_id: 1, name: 'Informatyka', average_grade: '4,7', term: 2, ects: 30, ects_debt: 0 }],
    });
  });

  it('reports an API failure as a tool error with a useful message', async () => {
    const { app } = setup((call) => {
      if (call.url.pathname.endsWith('grades/student/courses')) return new Response('{}', { status: 500 });
      return login(call) ?? {};
    });
    const reply = await callTool(app, ToolName.ListStudies);
    expect(reply.body.result?.isError).toBe(true);
    expect(reply.body.result?.content?.[0]?.text).toMatch(/unpaired|refused the request/);
  });
});
