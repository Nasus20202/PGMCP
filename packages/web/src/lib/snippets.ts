import { API_URL_HEADER } from '@pg-mcp/shared';

import { llmsTxtUrl, mcpEndpoint } from './constants';

/** The name the server gets in agents' MCP settings. */
const NAME = 'moja-pg';

export interface ConnectionDetails {
  /** The mPG credential (client id and secret, encoded); absent for OAuth sign-in. */
  credential?: string | undefined;
  /** Set only when the API differs from the default. */
  apiUrl?: string | undefined;
}

/** Headers an agent must send with every request. */
export function connectionHeaders({ credential, apiUrl }: ConnectionDetails): Record<string, string> {
  return {
    ...(credential !== undefined && { Authorization: `Bearer ${credential}` }),
    ...(apiUrl && { [API_URL_HEADER]: apiUrl }),
  };
}

const withHeaders = (details: ConnectionDetails) => {
  const headers = connectionHeaders(details);
  return Object.keys(headers).length > 0 ? { headers } : {};
};

/** Generic remote-MCP config accepted by most agents and IDEs (shape varies slightly by client). */
export function jsonConfig(details: ConnectionDetails): string {
  return JSON.stringify(
    { mcpServers: { [NAME]: { type: 'http', url: mcpEndpoint(), ...withHeaders(details) } } },
    null,
    2,
  );
}

/**
 * A prompt the user pastes into their agent, which then sets the server up by following llms.txt. It never holds
 * the credential: the agent asks for it in a temporary file, or the user signs in through OAuth.
 */
export function agentPrompt({ apiUrl }: { apiUrl?: string | undefined } = {}): string {
  const lines = [
    "Set up the Moja PG (mPG) MCP server so you can read my grades, timetable and dean's office messages.",
    '',
    `1. Read the setup guide at ${llmsTxtUrl()} and follow it.`,
    `2. Add the MCP server ${mcpEndpoint()} to your MCP settings as "${NAME}" (remote, Streamable HTTP).`,
    '3. Sign me in. If your client supports OAuth, use it: I will paste my mPG credential on the sign-in page. Otherwise do not ask me to paste the credential into the chat. Ask me to save it in a temporary file outside any git repository, and to tell you the file path. Never open or print that file yourself: pass it to commands with shell substitution, such as "$(cat PATH)", in the "Authorization: Bearer <credential>" header, and delete the file when you are done.',
  ];
  if (apiUrl) {
    lines.push(
      `   My mPG API is ${apiUrl}, not the default: send it as the ${API_URL_HEADER} header, or enter it on the sign-in page.`,
    );
  }
  lines.push(
    '4. Check the connection with list_studies, then tell me what you can do now.',
    '',
    'Never write my credential into a file that is committed to git.',
  );
  return lines.join('\n');
}

/** Claude Code: add the server, with its headers if any. */
export function claudeCodeCommand(details: ConnectionDetails): string {
  const headers = Object.entries(connectionHeaders(details)).map(([k, v]) => `  --header "${k}: ${v}"`);
  return [`claude mcp add --transport http ${NAME} ${mcpEndpoint()}`, ...headers].join(' \\\n');
}

/** A copyable config for one agent. */
export interface ConfigExample {
  title: string;
  code: string;
  /** Extra step after saving the config, e.g. how to sign in. */
  note?: string | undefined;
}

const tomlString = (value: string) => JSON.stringify(value);

const OPENCODE_SCHEMA = 'https://opencode.ai/config.json';

/** Name of the environment variable the Codex command reads the credential from. */
const CREDENTIAL_ENV_VAR = 'PG_MCP_CREDENTIAL';

/** Codex's config.toml; static headers go in an inline table. */
export function codexConfig(details: ConnectionDetails): string {
  const headers = Object.entries(connectionHeaders(details))
    .map(([k, v]) => `${tomlString(k)} = ${tomlString(v)}`)
    .join(', ');
  const lines = [`[mcp_servers.${NAME}]`, `url = ${tomlString(mcpEndpoint())}`];
  if (headers) lines.push(`http_headers = { ${headers} }`);
  return lines.join('\n');
}

/** Codex command; with a credential, it reads it from an environment variable (it cannot set other headers). */
export function codexCommand(details: ConnectionDetails): string {
  const add = `codex mcp add ${NAME} --url ${mcpEndpoint()}`;
  if (details.credential === undefined) return add;
  return `export ${CREDENTIAL_ENV_VAR}=${details.credential}\n${add} --bearer-token-env-var ${CREDENTIAL_ENV_VAR}`;
}

/** OpenCode's opencode.json: a remote server, with static headers if any. */
export function opencodeConfig(details: ConnectionDetails): string {
  return JSON.stringify(
    {
      $schema: OPENCODE_SCHEMA,
      mcp: {
        [NAME]: { type: 'remote', url: mcpEndpoint(), enabled: true, ...withHeaders(details) },
      },
    },
    null,
    2,
  );
}

const CUSTOM_API_NOTE = 'This command cannot set the mPG API header; use the file for a custom API.';

/** Examples for sending the credential as a header: generic, then a file and a command per agent. */
export function headerExamples(details: ConnectionDetails): ConfigExample[] {
  return [
    { title: 'Generic MCP config (JSON)', code: jsonConfig(details) },
    { title: 'Claude Code: file (.mcp.json)', code: jsonConfig(details) },
    { title: 'Claude Code: command', code: claudeCodeCommand(details) },
    { title: 'OpenCode: file (opencode.json)', code: opencodeConfig(details) },
    {
      title: 'OpenCode: command',
      code: 'opencode mcp add',
      note: 'Interactive, and it cannot set headers: choose “Remote”, enter the URL, then add the headers in the file above.',
    },
    { title: 'Codex: file (~/.codex/config.toml)', code: codexConfig(details) },
    {
      title: 'Codex: command',
      code: codexCommand(details),
      note: details.apiUrl ? CUSTOM_API_NOTE : undefined,
    },
  ];
}

/** Examples for OAuth sign-in: no credentials, the client runs the flow itself. */
export function oauthExamples(): ConfigExample[] {
  const url = mcpEndpoint();
  return [
    { title: 'Generic MCP config (JSON)', code: jsonConfig({}) },
    { title: 'Claude Code: file (.mcp.json)', code: jsonConfig({}) },
    {
      title: 'Claude Code: command',
      code: claudeCodeCommand({}),
      note: 'Then run /mcp in Claude Code and choose “Authenticate”.',
    },
    {
      title: 'OpenCode: file (opencode.json)',
      code: JSON.stringify({ $schema: OPENCODE_SCHEMA, mcp: { [NAME]: { type: 'remote', url } } }, null, 2),
    },
    { title: 'OpenCode: command', code: `opencode mcp auth ${NAME}`, note: 'Run it after saving the file.' },
    { title: 'Codex: file (~/.codex/config.toml)', code: codexConfig({}) },
    {
      title: 'Codex: command',
      code: codexCommand({}),
      note: `Codex detects OAuth and opens the sign-in. Later, run codex mcp login ${NAME} to sign in again.`,
    },
  ];
}
