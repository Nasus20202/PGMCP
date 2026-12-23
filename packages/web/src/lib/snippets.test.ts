import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  agentPrompt,
  claudeCodeCommand,
  codexCommand,
  codexConfig,
  connectionHeaders,
  headerExamples,
  jsonConfig,
  oauthExamples,
  opencodeConfig,
} from './snippets';

beforeEach(() => vi.stubGlobal('location', { origin: 'https://mcp.example' }));

describe('connectionHeaders', () => {
  it('sends only Authorization for the default API', () => {
    expect(connectionHeaders({ credential: 'c' })).toEqual({ Authorization: 'Bearer c' });
  });

  it('adds the API header for a custom API', () => {
    expect(connectionHeaders({ credential: 'c', apiUrl: 'https://api.example.org/' })).toEqual({
      Authorization: 'Bearer c',
      'X-PG-API-URL': 'https://api.example.org/',
    });
  });

  it('sends nothing without a credential', () => {
    expect(connectionHeaders({})).toEqual({});
  });
});

describe('snippets', () => {
  it('renders a generic JSON config', () => {
    const cfg = JSON.parse(jsonConfig({ credential: 'c', apiUrl: 'https://a.example' })) as {
      mcpServers: Record<string, unknown>;
    };
    expect(cfg.mcpServers['moja-pg']).toEqual({
      type: 'http',
      url: 'https://mcp.example/mcp',
      headers: { Authorization: 'Bearer c', 'X-PG-API-URL': 'https://a.example' },
    });
  });

  it('renders a Claude Code command with one --header per header', () => {
    const cmd = claudeCodeCommand({ credential: 'c', apiUrl: 'https://a.example' });
    expect(cmd).toContain('claude mcp add --transport http moja-pg https://mcp.example/mcp');
    expect(cmd.match(/--header/g)).toHaveLength(2);
  });

  it('renders OpenCode and Codex configs with the headers', () => {
    const details = { credential: 'c', apiUrl: 'https://a.example' };
    expect(JSON.parse(opencodeConfig(details))).toMatchObject({
      mcp: {
        'moja-pg': {
          type: 'remote',
          url: 'https://mcp.example/mcp',
          headers: { Authorization: 'Bearer c', 'X-PG-API-URL': 'https://a.example' },
        },
      },
    });
    expect(codexConfig(details)).toBe(
      '[mcp_servers.moja-pg]\nurl = "https://mcp.example/mcp"\n' +
        'http_headers = { "Authorization" = "Bearer c", "X-PG-API-URL" = "https://a.example" }',
    );
  });

  it('lists the same agents for headers and OAuth, and OAuth examples carry no credentials', () => {
    const titles = (list: { title: string }[]) => list.map((e) => e.title);
    expect(titles(oauthExamples())).toEqual(titles(headerExamples({ credential: 'c' })));
    expect(oauthExamples().every((e) => !/Bearer|token-env|headers/i.test(e.code))).toBe(true);
  });

  it('reads the Codex credential from an environment variable', () => {
    const cmd = codexCommand({ credential: 'c' });
    expect(cmd).toContain('export PG_MCP_CREDENTIAL=c');
    expect(cmd).toContain('--bearer-token-env-var PG_MCP_CREDENTIAL');
    expect(codexCommand({})).toBe('codex mcp add moja-pg --url https://mcp.example/mcp');
  });

  it('notes the custom API only where the command cannot set the header', () => {
    const examples = headerExamples({ credential: 'c', apiUrl: 'https://a.example' });
    const codex = examples.find((e) => e.title.startsWith('Codex: command'));
    expect(codex?.note).toContain('cannot set the mPG API header');
    expect(
      headerExamples({ credential: 'c' }).find((e) => e.title.startsWith('Codex: command'))?.note,
    ).toBeUndefined();
  });

  it('writes a prompt for the agent that names the API when custom', () => {
    expect(agentPrompt()).toContain('list_studies');
    expect(agentPrompt({ apiUrl: 'https://a.example' })).toContain('X-PG-API-URL');
    expect(agentPrompt()).not.toContain('X-PG-API-URL');
  });
});
