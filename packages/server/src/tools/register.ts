import { registerTools as sharedRegisterTools, type ToolErrors } from '@mcp-commons/worker';
import type { McpServer } from '@modelcontextprotocol/server';

import { MpgError, MpgTransportError } from '../mpg/errors.ts';
import type { ToolContext } from './define.ts';
import { TOOLS } from './definitions.ts';

/** How the shared registry recognises mPG's errors, for the logs and for what the model is told. */
export const errors: ToolErrors = {
  kind: (error) => {
    if (error instanceof MpgError) return String(error.status);
    if (error instanceof MpgTransportError) return 'transport';
    return 'internal';
  },
  isReportable: (error): error is Error => error instanceof MpgError || error instanceof MpgTransportError,
};

/** Registers the caller's tools on `server`; each call acts as `context.client`'s credential owner. */
export function registerTools(server: McpServer, context: ToolContext): void {
  sharedRegisterTools<unknown>(server, context, TOOLS, errors);
}
