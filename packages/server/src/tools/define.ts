import {
  defineTool as sharedDefineTool,
  Kind,
  type ToolContent,
  type ToolContext as SharedToolContext,
  type ToolDefinition as SharedToolDefinition,
  type ToolKind,
} from '@mcp-commons/worker';
import type * as z from 'zod/v4';

import type { Logger } from '../logger.ts';
import type { MpgClient } from '../mpg/client.ts';
import type { ToolName } from './names.ts';

export { Kind, type ToolContent, type ToolKind };
export { limitResult, MAX_RESULT_CHARS } from '@mcp-commons/worker';

/** What a tool run may use: the caller's mPG client and a logger already tagged with the caller. */
export interface ToolContext extends SharedToolContext<MpgClient> {
  logger: Logger;
}

/** A tool: validated input in, content blocks out. */
export interface ToolDefinition extends Omit<SharedToolDefinition<MpgClient>, 'name'> {
  readonly name: ToolName;
}

interface ToolSpec<Schema extends z.ZodObject> {
  name: ToolName;
  description: string;
  kind: ToolKind;
  input: Schema;
  run(context: ToolContext, input: z.output<Schema>): Promise<unknown>;
}

export function defineTool<Schema extends z.ZodObject>(spec: ToolSpec<Schema>): ToolDefinition {
  return sharedDefineTool<Schema, MpgClient>(spec) as ToolDefinition;
}
