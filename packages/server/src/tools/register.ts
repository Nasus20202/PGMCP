import type { McpServer } from '@modelcontextprotocol/server';

import { MpgError, MpgTransportError } from '../mpg/errors.ts';
import { type ToolContent, type ToolContext, type ToolDefinition } from './define.ts';
import { TOOLS } from './definitions.ts';

/** A tool call slower than this is logged as a warning. */
const SLOW_MS = 5000;

export const annotationsOf = (tool: ToolDefinition) => ({
  readOnlyHint: tool.kind.readOnly,
  destructiveHint: tool.kind.destructive,
  idempotentHint: tool.kind.idempotent,
  openWorldHint: false,
});

/** Registers the caller's tools on `server`; each call acts as `context.client`'s credential owner. */
export function registerTools(server: McpServer, context: ToolContext): void {
  for (const tool of TOOLS) {
    server.registerTool(
      tool.name,
      {
        description: tool.description,
        inputSchema: tool.input,
        annotations: annotationsOf(tool),
      },
      (args) => runTool(tool, context, args),
    );
  }
}

/** A short, non-sensitive label for why a tool failed, for the logs. */
function failureKind(error: unknown): string {
  if (error instanceof MpgError) return String(error.status);
  if (error instanceof MpgTransportError) return 'transport';
  return 'internal';
}

const sizeOf = (content: ToolContent[]): number => content.reduce((sum, block) => sum + block.text.length, 0);

async function runTool(tool: ToolDefinition, context: ToolContext, args: unknown) {
  const { logger } = context;
  const started = Date.now();
  try {
    const content = await tool.execute(context, args);
    const ms = Date.now() - started;
    const fields = { tool: tool.name, ok: true, chars: sizeOf(content), ms };
    if (ms >= SLOW_MS) logger.warn(`tool ${tool.name} ok but slow ${ms}ms`, fields);
    else logger.info(`tool ${tool.name} ok ${ms}ms`, fields);
    return { content };
  } catch (error) {
    const kind = failureKind(error);
    const ms = Date.now() - started;
    logger.info(`tool ${tool.name} failed (${kind}) ${ms}ms`, {
      tool: tool.name,
      ok: false,
      error: kind,
      ms,
    });
    // Errors from mPG are meaningful to the model; anything else is a bug we must not leak.
    if (error instanceof MpgError || error instanceof MpgTransportError) {
      return { isError: true, content: [{ type: 'text' as const, text: error.message }] };
    }
    logger.error('tool failed unexpectedly', { tool: tool.name, error: String(error) });
    return { isError: true, content: [{ type: 'text' as const, text: 'Internal error' }] };
  }
}
