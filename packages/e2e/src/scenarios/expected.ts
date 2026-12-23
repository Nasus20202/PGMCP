import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { expectMatchesFile } from '@mcp-commons/e2e';

/** Where the expected responses live: `expected/<area>/<name>.json`. */
const EXPECTED = join(dirname(fileURLToPath(import.meta.url)), 'expected');

/** Compares a tool's answer with the file in `expected/`. */
export function expectedResponse(name: string, actual: unknown): void {
  expectMatchesFile(EXPECTED, name, actual);
}
