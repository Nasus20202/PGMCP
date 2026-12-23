import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  authorizationUrl,
  type FakeModel,
  McpClient,
  run,
  type RunResult,
  type Stack,
  startFakeModel,
  startStack,
  type Step,
} from '@mcp-commons/e2e';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';

import { mockApis } from '../mock/api.ts';
import { ALICE_CREDENTIAL, API_URL } from '../mock/data.ts';
import { type ClientDriver, DRIVERS, installed } from './drivers.ts';
import { approveAuthorization } from './oauth.ts';

/*
 * The verification matrix: each coding-agent CLI (rows) is pointed at the real Worker over HTTP: with the credential
 * in its MCP configuration, and through OAuth where the CLI can sign in without a terminal. A scripted model (see
 * fake-model.ts) makes the CLI call the tools below, so no model account or login is involved. Each tool is a
 * column: did the call reach the API, and did the result come back to the model?
 */

interface ToolCase extends Step {
  /** The request the Worker must have made to the API, as `POST /api/<path>`. */
  api: string;
  /** Text the model must get back. */
  returns: string;
}

const CASES: ToolCase[] = [
  { tool: 'list_studies', args: {}, api: 'POST /api/grades/student/courses', returns: 'Informatyka' },
  {
    tool: 'get_grades',
    args: { course_id: 468585, term_number: 2 },
    api: 'POST /api/grades/student/classes',
    returns: 'Elementy bioinformatyki',
  },
  {
    tool: 'list_timetable_courses',
    args: {},
    api: 'POST /api/timetable/student/courses',
    returns: 'Technologie geoinformatyczne',
  },
  {
    tool: 'get_timetable',
    args: { course_id: 15450, from: 1797235200, to: 1797246000, year: 2026, sem: '1' },
    api: 'POST /api/timetable/student/timetable',
    returns: 'Zespołowy projekt badawczy II',
  },
  {
    tool: 'list_deans_messages',
    args: { limit: 2 },
    api: 'POST /api/messages/all',
    returns: 'Życzenia świąteczne',
  },
  {
    tool: 'get_deans_message',
    args: { id: 7342552 },
    api: 'POST /api/messages/detail',
    returns: 'Drodzy Studenci',
  },
  { tool: 'list_mfa_requests', args: {}, api: 'POST /api/login/mfa/requests', returns: 'pending' },
  {
    tool: 'get_notification_settings',
    args: {},
    api: 'POST /api/notifications/user-settings',
    returns: 'grade',
  },
  { tool: 'list_news', args: { limit: 1 }, api: 'POST /api/news/', returns: 'Pierwszy e-dyplom' },
  { tool: 'get_news_article', args: { id: 5009 }, api: 'POST /api/news/', returns: '17 grudnia' },
  { tool: 'list_events', args: {}, api: 'POST /api/news/events', returns: 'Gala' },
  { tool: 'list_buildings', args: {}, api: 'POST /api/campus/buildings', returns: 'Gmach Główny' },
  { tool: 'list_rooms', args: { building_id: 2 }, api: 'POST /api/campus/rooms', returns: 'NE Aud1L' },
  { tool: 'search_rooms', args: { query: 'aud' }, api: 'POST /api/campus/rooms', returns: 'NE Aud1L' },
  { tool: 'list_units', args: {}, api: 'POST /api/campus/units', returns: 'Katedra Algorytmów' },
  {
    tool: 'search_employees',
    args: { query: 'dorota' },
    api: 'POST /api/campus/employees',
    returns: 'Dorota Abdul-Samad',
  },
  {
    tool: 'get_employee',
    args: { person_number: 24848 },
    api: 'POST /api/campus/employees',
    returns: 'algorytmami',
  },
  {
    tool: 'find_route',
    args: { from_building: 2, from_room: 938, to_building: 2, to_room: 939 },
    api: 'POST /api/campus/navigate',
    returns: 'building_2_0_1',
  },
  { tool: 'get_links', args: {}, api: 'POST /api/links/offer', returns: 'ects.pg.edu.pl' },
];

/** `E2E_CLIENTS=codex,claude` runs only those rows (CI runs one per job, each with only its CLI installed). */
const SELECTED = process.env.E2E_CLIENTS?.split(',').map((name) => name.trim());

const MATRIX = DRIVERS.filter((driver) => !SELECTED || SELECTED.includes(driver.command)).flatMap((driver) =>
  (['credential', 'oauth'] as const)
    .filter((auth) => auth !== 'oauth' || driver.login)
    .map((auth) => ({
      driver,
      auth,
      name: `${driver.name}, ${auth === 'oauth' ? 'OAuth sign-in' : 'credential in the config'}`,
    })),
);

/** Set where the CLIs are meant to be installed (CI), so that a missing one fails instead of skipping. */
const REQUIRED = !!process.env.E2E_REQUIRE_CLIENTS;
const RUN_TIMEOUT_MS = 90_000;

const environment = (driver: ClientDriver, setup: Parameters<ClientDriver['env']>[0]) => ({
  PATH: process.env.PATH ?? '',
  ...driver.env(setup),
});

describe.each(MATRIX)('$name', ({ driver, auth }) => {
  const version = installed(driver.command);
  let stack: Stack<ReturnType<typeof mockApis>['network']>;
  let model: FakeModel;
  let result: RunResult;
  let signIn: RunResult | undefined;
  let home: string;
  /** What reached the API during the run. */
  let requests: { call: string; device: string | undefined }[];

  if (!version && REQUIRED) it('is installed', () => expect.fail(`${driver.command} is not on PATH`));

  describe.skipIf(!version)(`(${version})`, () => {
    beforeAll(
      async () => {
        home = mkdtempSync(join(tmpdir(), `mcp-client-${driver.command}-`));
        const cwd = join(home, 'work');
        mkdirSync(cwd);
        stack = await startStack({
          bundleDir: inject('bundleDir'),
          webDir: inject('webDir'),
          name: 'pg-mcp',
          network: () => mockApis().network,
          env: { PG_API_URL: API_URL, ALLOWED_API_HOSTS: '*' },
          oauth: true,
        });
        model = await startFakeModel(driver.invoker, CASES);
        const setup = {
          modelUrl: model.url,
          mcpUrl: `${stack.url}/mcp`,
          credential: auth === 'oauth' ? undefined : ALICE_CREDENTIAL,
          home,
        };
        const env = environment(driver, setup);

        if (auth === 'oauth' && driver.login) {
          let approval: Promise<void> | undefined;
          signIn = await run(driver.login.command ?? driver.command, driver.login.args(setup), {
            env,
            cwd,
            timeoutMs: RUN_TIMEOUT_MS,
            openStdin: true,
            onOutput: (output) => {
              const url = authorizationUrl(output);
              if (url && !approval) approval = approveAuthorization(url);
            },
          });
          await approval;
          await driver.login.cleanup?.(setup);
          stack.network.reset();
        }

        result = await run(driver.command, driver.args(setup), { env, cwd, timeoutMs: RUN_TIMEOUT_MS });
        requests = stack.network.api.requests.map((r) => ({
          call: `${r.method} ${r.url.pathname}`,
          device: r.device,
        }));
      },
      RUN_TIMEOUT_MS * 2 + 10_000,
    );

    afterAll(async () => {
      await model.stop();
      await stack.stop();
      if (!process.env.E2E_KEEP_HOME) rmSync(home, { recursive: true, force: true });
    });

    if (auth === 'oauth') {
      it('signs in through the consent flow', () => {
        const tail = `${signIn?.stdout.slice(-1500)}\n${signIn?.stderr.slice(-1500)}`;
        expect(signIn?.timedOut, tail).toBe(false);
        expect(signIn?.code, tail).toBe(0);
      });
    }

    it('runs the scripted session to the end', () => {
      const tail = `${result.stdout.slice(-1500)}\n${result.stderr.slice(-1500)}`;
      expect(result.timedOut, tail).toBe(false);
      expect(result.code, tail).toBe(0);
      expect(model.transcript.stuckOn, 'the client never offered this tool').toBeUndefined();
    });

    it.skipIf(!driver.listsAllTools)('is offered every tool the server has', async () => {
      const served = (await McpClient.bearer(stack.worker, ALICE_CREDENTIAL).listTools()).map(
        (tool) => tool.name,
      );
      expect(served.length).toBeGreaterThanOrEqual(CASES.length);
      expect([...model.transcript.offered].sort()).toEqual(served.sort());
    });

    it('acts as the paired device and no other', () => {
      const devices = requests.map((r) => r.device).filter((d) => d !== undefined);
      expect(devices.length).toBeGreaterThan(0);
      for (const device of devices) expect(device).toBe('alice-client-id');
    });

    describe.each(CASES)('$tool', (step) => {
      it('reaches the API through the Worker', () => {
        expect(requests.map((r) => r.call)).toContain(step.api);
      });

      it('returns the result to the model', () => {
        const output = model.transcript.outputs[CASES.indexOf(step)];
        expect(output, 'the client never sent the tool result back').toBeDefined();
        expect(output?.text).toContain(step.returns);
      });
    });
  });
});
