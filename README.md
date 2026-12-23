# pg-mcp

An MCP server for **Moja PG (mPG)** at Gdańsk University of Technology, running on Cloudflare Workers. It lets an AI
agent read a student's grades, timetable and dean's office messages, plus campus news, events and the staff
directory. It is stateless: every request carries the user's own mPG credential (the client id and secret of a paired
device), and nothing is stored.

A sister project of [MoodleMCP](https://github.com/Nasus20202/MoodleMCP),
[NtfyMCP](https://github.com/Nasus20202/NtfyMCP) and [OutlookMCP](https://github.com/Nasus20202/OutlookMCP), with the
same structure.

## Connect an agent

Add a remote MCP server (Streamable HTTP) at `https://<your-host>/mcp`, and authenticate in one of two ways. Both end
up using the same mPG credential.

**Header.** Send `Authorization: Bearer <credential>` (or `X-PG-Token: <credential>`). To use an API other than the
default, also send `X-PG-API-URL: https://<api-host>/api/`.

```sh
claude mcp add --transport http moja-pg https://<your-host>/mcp --header "Authorization: Bearer <credential>"
```

**OAuth**, for clients that cannot send headers (ChatGPT, claude.ai connectors). Add just the URL. The client opens a
page on this server where you paste your mPG credential; the client then receives an encrypted access token that
carries it. Needs `OAUTH_SECRET` (see [Configuration](#configuration)); without it the OAuth routes are off. Use
dynamic client registration, or leave the client ID and secret empty.

**Getting a credential:** on the setup page at `/`, pair a device the way the mPG app does. Scan the QR code from
Moja PG (Moje konto → Urządzenia mobilne → Dodaj nowe urządzenie) or sign in through the browser, and the page gives
you a credential (`pgc1.…`). The server never sees your password.

## Tools

All tools are read-only. `GET /api/tools` lists them with their arguments, and each description tells the agent which
tool to call next and where its ids come from.

| Area      | Tools                                                                                                          |
| --------- | -------------------------------------------------------------------------------------------------------------- |
| Studies   | `list_studies`, `get_grades`                                                                                   |
| Timetable | `list_timetable_courses`, `get_timetable`                                                                      |
| Messages  | `list_deans_messages`, `get_deans_message`, `list_mfa_requests`, `get_notification_settings`                   |
| Campus    | `list_buildings`, `list_rooms`, `search_rooms`, `list_units`, `search_employees`, `get_employee`, `find_route` |
| News      | `list_news`, `get_news_article`, `list_events`, `get_links`                                                    |

Results are trimmed to what a model needs and capped at 80,000 characters. Reading a message does not mark it read in
Moja PG; MFA requests can only be listed, not approved.

## Configuration

Set `vars` in `wrangler.jsonc`, or in `.dev.vars` locally. `OAUTH_SECRET` is a secret, not a var.

| Variable            | Default                         | Meaning                                                                                                  |
| ------------------- | ------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `PG_API_URL`        | `https://mobile.pg.edu.pl/api/` | default mPG API base URL                                                                                 |
| `ALLOWED_API_HOSTS` | `*`                             | hosts callers may pick, comma-separated; `*` is any public https host; empty is only `PG_API_URL`'s host |
| `LOG_LEVEL`         | `info`                          | `debug` also logs successful mPG calls                                                                   |
| `OAUTH_SECRET`      | unset                           | 32+ random characters (`openssl rand -hex 32`); enables OAuth. Keep it stable                            |

With `*`, anyone can use your deployment to reach any public mPG API; restrict the list if you don't want that.
Private addresses (localhost, IP literals, `.local`, `.internal`) are refused either way.

### How the mPG API works

The mPG app's API is a signed-POST API: every request is a `POST` of a JSON body whose `hash` is the SHA-256 of the
other parameter values (sorted by key, concatenated) plus a constant that ships in the app. A pairing produces a
`client_id` and `client_secret`; logging in with them (`auth/initlogin` then `auth/login`) produces an access token
that the authenticated endpoints take in the body. A new login invalidates the previous token, and removing the device
in Moja PG kills the credential.

### OAuth tokens

Client ids, codes, access tokens and refresh tokens are all sealed (AES-256-GCM, key derived from `OAUTH_SECRET`), so
nothing is stored. The sealed payload holds the mPG client id, client secret and API URL. Codes require PKCE (S256).

| Token         | Lifetime   |
| ------------- | ---------- |
| client id     | no expiry  |
| code          | 60 seconds |
| access token  | 12 hours   |
| refresh token | 90 days    |

A single OAuth token cannot be revoked (rotating `OAUTH_SECRET` signs everyone out), but removing the paired device
in Moja PG ends every grant that carries its credential.

### Logging

Logs are JSON lines (`wrangler tail`, or the dashboard), one per request. Each carries `ip` (Cloudflare's
`CF-Connecting-IP`) and `tokenId`, the first 12 hex characters of the SHA-256 of the credential, so you can follow one
user without seeing their credential. Credentials, access tokens, pairing keys and message text are never logged. The
IP address is personal data under GDPR, so mind your retention settings.

## Development

Needs Node 26.11 or newer (see `.node-version`) and [pnpm](https://pnpm.io) (`corepack enable` picks the right version).

```sh
pnpm install
pnpm dev            # Worker on :8787 + Vite on :5173; open :5173
pnpm check          # ESLint, Prettier, typecheck, unit tests with coverage, end-to-end tests
pnpm test:browser   # Playwright tests of the setup and OAuth pages
pnpm test:clients   # Claude Code, Codex and opencode against the Worker (needs those CLIs installed)
pnpm test:scenarios # scenarios against the mock mPG API
pnpm format         # fix what can be fixed
```

Code lives in `packages/`: `shared`, `server` (the Worker), `web` (the setup page) and `e2e`. Unit tests cover
`server`, `shared` and the setup page's logic (`pnpm test:coverage`). The end-to-end tests run the bundled Worker in
workerd against a mock mPG API, so they need no network. The browser tests need Chromium: run
`pnpm --filter @pg-mcp/e2e exec playwright install chromium` once. The client tests run the real CLIs, which need
no login: a scripted model stands in for the provider (`packages/e2e/src/clients`). The scenario tests run the Worker
against the same mock API in its own process. See [AGENTS.md](AGENTS.md) for conventions and how to add a tool.

## Deploy

```sh
pnpm exec wrangler login
pnpm exec wrangler secret put OAUTH_SECRET
pnpm run deploy
```

`wrangler.jsonc` routes the Worker to `pgmcp.nasus.dev`; change or remove `routes` for your own.

On GitHub, three workflows do this instead:

| Workflow      | When                       | What it does                                                                                                                |
| ------------- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `ci.yml`      | every pull request         | lint, typecheck, unit tests, e2e, a dry-run build; browser tests; one job per agent CLI; scenarios against the mock mPG API |
| `deploy.yml`  | every push to `main`       | runs `ci.yml`, then deploys to production                                                                                   |
| `preview.yml` | pull request opened/closed | deploys a Worker Preview at `https://pr-<n>-pg-mcp.<account>.workers.dev`, comments its URL, deletes it on close            |

They need the repository secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `OAUTH_SECRET` and
`PREVIEW_OAUTH_SECRET` (a different value, so a preview cannot mint production tokens; generate both with
`openssl rand -hex 32`). Pull requests from forks get no secrets and no preview. `main` is protected by a ruleset:
changes land through pull requests (rebase or squash) once the CI jobs pass.

Dependencies are pinned to exact versions (npm packages, GitHub Actions by commit, and the agent CLIs in `ci.yml`
through `# renovate:` comments). [Renovate](https://docs.renovatebot.com) updates all of them with the shared preset
`github>Nasus20202/renovate`; `renovate.json` adds regenerating the Worker types when wrangler changes and one weekly
pull request for the agent CLIs.
