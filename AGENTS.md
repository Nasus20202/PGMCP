# AGENTS.md

Stateless MCP server for Moja PG (mPG) on Cloudflare Workers, plus a Svelte setup page. See [README.md](README.md)
for what it does and how to run and deploy it. This file is what you need to change it safely.

## Layout

pnpm workspaces, TypeScript throughout (Node and pnpm versions are pinned in `.node-version` and `packageManager`).

- `packages/shared`: types and pure logic used by both sides (API bodies, header names, credential encoding, pairing
  link parsing). Consumed as source, no build step.
- `packages/server`: the Worker. Entry `src/worker.ts`; Hono app in `app.ts`; MCP endpoint `mcp.ts`; `mpg/` client
  (signing, HTTP, types); `tools/`; `oauth/` and `routes/oauth.ts`. Shared Worker plumbing (logging, body limits,
  request logging, error handler, OAuth routes/sealer, policy, tool registration) comes from `@mcp-commons/worker`.
- `packages/web`: Svelte 5 + Tailwind 4, built by Vite into `packages/web/dist` and served as static assets. Besides
  the setup page it holds the OAuth consent screen at `/connect` (`/oauth/authorize` redirects there; `/oauth/request`
  and `POST /oauth/authorize` are its JSON backend). `public/_headers` gives it a no-framing CSP. Shared shell,
  components (`NotFoundCard`, `QRDropzone`, `CopyButton`, etc.), API helpers and config snippets come from
  `@mcp-commons/web`.
- `packages/e2e`: end-to-end tests. They run the bundled Worker in workerd (Miniflare) with the outbound network
  replaced by a mock mPG API (`src/mock/api.ts`, faithful to the real one: signed POSTs, the login handshake and a new
  login invalidating the old token, generic 500s); `src/world.ts` is the per-suite setup. The harness itself
  (workerd runner, MCP client, fake model, agent drivers, browser stack, expected files) comes from
  `@mcp-commons/e2e`; ESLint, Prettier and TypeScript base configs come from `@mcp-commons/config`. All
  `@mcp-commons/*` packages are git dependencies on `Nasus20202/MCPCommons` pinned by Renovate; only provider-specific
  code lives here.
  Browser tests (Playwright, `src/browser/*.spec.ts`, `pnpm test:browser`) drive the built setup page and consent
  page against the same stack. Client tests (`src/clients/*.client.test.ts`, `pnpm test:clients`, a CI job per CLI)
  run the real Claude Code, Codex and opencode CLIs against the Worker, with the credential configured, through OAuth
  (the real consent page in Chromium; Claude Code's sign-in is driven through its terminal UI by `claude-login.py`,
  which needs python3). Scenario tests (`src/scenarios/*.scenario.test.ts`, `pnpm test:scenarios`) run the Worker
  against the same mock API in its own process. What a tool answers in the mock suite is kept as files,
  `src/expected/tools/<tool>.json`: after changing a tool, run with `UPDATE_EXPECTED=1` and read the diff.
- `wrangler.jsonc`: `/mcp`, `/api/*`, `/oauth/*` and `/.well-known/*` run the Worker first; everything else is an
  asset.

## Commands

```sh
pnpm check           # ESLint + Prettier + typecheck + unit tests with coverage + e2e: run before finishing any change
pnpm format          # eslint --fix and prettier --write
pnpm test:coverage   # the unit tests alone, with the coverage report (coverage/index.html)
pnpm test:browser    # Playwright; not part of check (needs NODE_OPTIONS=--experimental-strip-private-modules, set in the script)
pnpm test:clients    # real coding-agent CLIs against the Worker; not part of check
pnpm test:scenarios  # scenarios against the mock mPG API; not part of check
pnpm types           # regenerate packages/server/worker-configuration.d.ts after editing wrangler.jsonc
pnpm run deploy      # not `pnpm deploy`, which is a different built-in command
```

## Rules that matter

- **Read-only, always.** Every mPG call goes through `MpgClient` (`mpg/client.ts`), which only knows the read calls:
  grades, timetable, messages, MFA requests, notification settings, news, events, campus, links. Nothing marks a
  message read, approves an MFA request or changes a setting. The one other path is `pairDevice` / `checkCredential`,
  used only by `/api/pair`, `/api/check` and the OAuth consent form.
- **Every request is signed.** The API takes a `POST` JSON body whose `hash` is the SHA-256 of the other parameter
  values (sorted by key, concatenated) plus the app constant (`mpg/sign.ts`). The constant ships in the app, so it is
  a var, not a secret. The access token goes in the body, never in a header.
- **Never log or return secrets.** Credentials, client secrets, access tokens, pairing keys, OAuth codes and sealed
  values must not appear in logs, errors or responses. Users are identified in logs only by `ip` and `tokenId`
  (`http/client-info.ts`). Log outcomes and sizes (`op`, `ok`, `ms`, `items`), never bodies, message text or parameter
  values. The one exception is `api`, the validated API base URL.
- **API policy is a security boundary.** `X-PG-API-URL` is caller-controlled; `ApiPolicy` keeps the Worker from
  becoming an open proxy. Apply it to any new code path that contacts a caller-supplied URL (as `/api/pair`,
  `/api/check` and the OAuth consent page do).
- **Stateless.** No user-dependent module state, no storage bindings. A fresh MCP server is built per request. OAuth
  follows the same rule: `oauth/sealer.ts` seals client ids, codes, access and refresh tokens (AES-GCM, key from
  `OAUTH_SECRET`), and the access token carries the mPG client id and secret. Redirect URIs live inside the sealed
  client id and are matched exactly; never redirect to an unvalidated URI.
- **A new login invalidates the previous access token.** `MpgClient` mints one per request and re-logs in once on a
  failure, in case the token was rotated. Never cache an access token across requests.
- **Call `fetch` as a plain function.** On Workers, `this.fetchImpl(...)` throws "Illegal invocation".
- **Times are Warsaw time.** mPG sends timetable times as Unix seconds and news/event times as naive
  `YYYY-MM-DD HH:MM:SS` strings with no zone; everything the tools return is ISO 8601 with the Warsaw offset (`+01:00`
  or `+02:00`), rendered by `mpg/time.ts` (`warsawIso`, `warsawIsoFromNaive`). Never use `toISOString()` for a
  user-facing time: it is UTC and a 09:00 class would show as 08:00. Lists a model may `limit` are sorted (timetable
  and events by start, messages and news newest first) before slicing.
- **Types live in their own files** (`packages/shared/src/api.ts`, `packages/server/src/mpg/types.ts`,
  `packages/web/src/lib/types/`). API shapes are defined once and used by server and web.

## Adding a tool

1. Add a name to `ToolName` (`tools/names.ts`).
2. If it needs a new mPG call, add a method to `MpgClient`, keeping the rules above.
3. Add a `defineTool({...})` entry in `tools/definitions.ts` (zod input schema, `Kind.Read`, `run`), shaping the
   result in `tools/shape.ts`.
4. Add tests to `app.test.ts` / `tools/definitions.test.ts` for the mapping and the result. Unit coverage must stay
   above the thresholds in `vitest.config.ts`.
5. Teach the mock API the call if it is new (`packages/e2e/src/mock/api.ts`, faithful to the real one), add a row to
   `CASES` in `tools.e2e.test.ts` (that suite fails if a tool has no row) and run with `UPDATE_EXPECTED=1`. Add a
   step to `CASES` in `clients.client.test.ts` and a scenario.

Write the description for the model: say what the tool does and returns, when to prefer a sibling tool, and which
tool an argument comes from (`describe()` on the argument repeats it).

## Client tests

The client matrix is the most fragile suite, because it drives real CLIs that change often (Renovate bumps them
weekly). Known adjustments, in `src/clients/`:

- Codex asks before running a tool that is not read-only, and `codex exec` cannot ask, so the driver sets
  `mcp_servers.mojapg.default_tools_approval_mode="approve"`.
- opencode's `mcp auth` starts a background service on a fixed port, which an opencode already running on the machine
  holds; the driver writes a free port to the isolated `service.json` first.
- Claude Code's sign-in is driven through its terminal UI (`claude-login.py`), which waits for the prompt's footer.
  Its wording changes between versions and with notices; when the login fails with "the UI never became ready", read
  the screen in the error and add what the footer says now to `wait_for`.

When a new CLI version breaks a row, fix the driver, not the server, unless the server breaks the MCP spec.

## CI, previews and Renovate

- `ci.yml` runs on pull requests and is reused by `deploy.yml` for `main`. The jobs `Lint, typecheck, test, build`,
  `Browser tests (Playwright)`, `Client compatibility (claude|codex|opencode)` and `Scenarios (mock mPG API)` are
  required by the `default` ruleset; a renamed job must be renamed there too.
- `preview.yml` deploys `wrangler preview --name pr-<n>` with the `previews` block of `wrangler.jsonc` (a Preview
  inherits nothing from production, so vars are repeated there) and its own `PREVIEW_OAUTH_SECRET`.
- Every dependency is pinned and Renovate keeps it current: npm packages, Actions (by commit), `.node-version`,
  `packageManager` and the CLIs in `ci.yml` (`# renovate:` comments). Pin anything new the same way so Renovate sees
  it.

## Conventions

- Strict TypeScript with `erasableSyntaxOnly`: no enums, namespaces or constructor parameter properties; use
  `as const` objects with a matching type. Import local files with the `.ts` extension. Zod is imported as `zod/v4`.
- Interfaces, not type aliases, for object shapes (an ESLint rule).
- Style is enforced by ESLint (type-aware) and Prettier; run `pnpm format` instead of fixing it by hand. `no-console`
  is an error; the logger is the one place that may use the console.
- Keep Svelte components thin: logic goes in `packages/web/src/lib` (or `shared`) where it is unit tested and counted
  in coverage.
- Tests sit next to the code (`*.test.ts`). Use `fakeApi` from `server/src/test-utils.ts` instead of the network, and
  `server/src/app-test-utils.ts` to drive the whole app (`rpc`, `callTool`). Code that cannot be reached (a guard of
  a library contract) is marked with a `v8 ignore` comment saying why; prefer removing it.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org): `type(scope): summary`, imperative,
  lowercase. One logical change per commit.

## Dependencies

- Pin exact versions; Renovate does the updates. Do not loosen ranges or hand-bump versions.
- Keep the `typescript` and `@typescript/native` aliases in the root `package.json` as they are: tools need the first,
  `tsc` comes from the second.
- A package that needs a build script must be approved in `allowBuilds` in `pnpm-workspace.yaml`.
