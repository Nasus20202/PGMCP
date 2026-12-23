import type { ToolsResponse } from '@pg-mcp/shared';
import type { Page } from '@playwright/test';

import { ALICE_CREDENTIAL, ALICE_PAIRING_LINK, API_URL } from '../mock/data.ts';
import { expect, test } from './fixtures.ts';

/** The page's clipboard, read in the browser (this package's types have no DOM). */
const readClipboard = (page: Page): Promise<string> =>
  page.evaluate(() =>
    (
      globalThis as unknown as { navigator: { clipboard: { readText(): Promise<string> } } }
    ).navigator.clipboard.readText(),
  );

const mcpCall = (name: string, args: Record<string, unknown> = {}) => ({
  jsonrpc: '2.0',
  id: 1,
  method: 'tools/call',
  params: { name, arguments: args },
});

const MCP_HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };

test.describe('setup page (no OAuth)', () => {
  test('shows the three steps with the default API filled in', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle('Moja PG MCP');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Moja PG MCP');
    await expect(page.getByRole('heading', { name: 'Connect your Moja PG account' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Add it to your agent' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'What your agent can do' })).toBeVisible();
    await expect(page.getByLabel('mPG API')).toHaveValue(API_URL);
    await expect(page.locator('code', { hasText: '/mcp' }).first()).toHaveText(/\/mcp$/);
  });

  test('lists every tool with what it does, and expands them', async ({ page, request }) => {
    const { tools } = (await (await request.get('/api/tools')).json()) as ToolsResponse;
    await page.goto('/');
    await expect(page.getByText(`${tools.length} tools, loaded live from the server.`)).toBeVisible();
    await expect(page.locator('.tool-row')).toHaveCount(tools.length);
    const badge = (tool: string) =>
      page
        .locator('.tool-row')
        .filter({ has: page.getByRole('heading', { name: tool, exact: true }) })
        .locator('.badge');
    await expect(badge('list_studies')).toHaveText('read-only');
    await expect(badge('get_grades')).toHaveText('read-only');

    await page.getByRole('button', { name: 'Expand all' }).click();
    await expect(page.locator('details.tool-row[open]')).toHaveCount(tools.length);
    await page.getByRole('button', { name: 'Collapse all' }).click();
    await expect(page.locator('details.tool-row[open]')).toHaveCount(0);
  });

  test('does not offer OAuth when the server has none', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Send a header' })).toBeVisible();
    await expect(page.getByText('Option A: sign in with OAuth')).toHaveCount(0);
  });

  test('pairs a device from a pasted link and builds the header, hidden until asked for', async ({
    page,
    stack,
  }) => {
    await page.goto('/');
    await page.getByRole('tab', { name: 'Paste a credential' }).click();
    await page.getByLabel('Credential').fill(ALICE_CREDENTIAL);
    await page.getByRole('button', { name: 'Check credential' }).click();
    await expect(page.getByText('✓ Credential ready')).toBeVisible();

    const header = page.locator('code', { hasText: 'Authorization: Bearer' });
    await expect(header).not.toContainText(ALICE_CREDENTIAL);
    await page.getByRole('button', { name: 'Show' }).first().click();
    await expect(header).toContainText(`Authorization: Bearer ${ALICE_CREDENTIAL}`);

    await page.getByRole('button', { name: 'Copy value' }).first().click();
    const copied = await readClipboard(page);
    expect(copied).toBe(`Bearer ${ALICE_CREDENTIAL}`);
    const response = await page.request.post('/mcp', {
      headers: { ...MCP_HEADERS, Authorization: copied },
      data: mcpCall('list_studies'),
    });
    expect(await response.text()).toContain('Informatyka');
    expect(stack.network.api.requests.some((r) => r.url.pathname === '/api/grades/student/courses')).toBe(
      true,
    );
  });

  test('pairs a device through the browser sign-in link', async ({ page, stack }) => {
    await page.goto('/');
    await page.getByRole('tab', { name: 'Browser sign-in' }).click();
    await page.getByPlaceholder('mobilepg://connect?tid=…&n=…').fill(ALICE_PAIRING_LINK);
    await expect(page.getByText('✓ Credential ready')).toBeVisible();
    expect(stack.network.api.requests.map((r) => r.url.pathname)).toEqual([
      '/api/auth/initpairing',
      '/api/auth/pairing',
    ]);
  });

  test('explains a bad pairing link and a rejected credential', async ({ page, stack }) => {
    await page.goto('/');
    await page.getByRole('tab', { name: 'Browser sign-in' }).click();
    await page.getByPlaceholder('mobilepg://connect?tid=…&n=…').fill('https://example.com/?n=1,abc');
    await expect(page.getByRole('alert')).toContainText('not an mPG pairing link');

    stack.network.api.pairings.length = 0;
    await page.getByPlaceholder('mobilepg://connect?tid=…&n=…').fill(ALICE_PAIRING_LINK);
    await expect(page.getByRole('alert')).toContainText('expired');

    await page.getByRole('tab', { name: 'Paste a credential' }).click();
    await page.getByLabel('Credential').fill('pgc1.bm9wZQ');
    await page.getByRole('button', { name: 'Check credential' }).click();
    await expect(page.getByRole('alert')).toContainText('not an mPG credential');
  });

  test('shows a not-found page for unknown paths', async ({ page }) => {
    await page.goto('/nowhere');
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
    await page.getByRole('link', { name: 'Back to setup' }).click();
    await expect(page.getByRole('heading', { name: 'Connect your Moja PG account' })).toBeVisible();
  });

  test('serves a setup guide for agents', async ({ page }) => {
    const guide = await page.request.get('/llms.txt');
    expect(await guide.text()).toContain('# Moja PG MCP');
  });
});
