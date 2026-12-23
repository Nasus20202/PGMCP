import type * as z from 'zod/v4';

import type { Logger } from '../logger.ts';
import type { MpgClient } from '../mpg/client.ts';
import type { ToolName } from './names.ts';

/** One block of a tool result, as MCP clients receive it. */
export interface ToolContent {
  type: 'text';
  text: string;
}

/** What a tool run may use: the caller's mPG client and a logger already tagged with the caller. */
export interface ToolContext {
  client: MpgClient;
  logger: Logger;
}

/** How a tool behaves, as MCP annotations tell clients (which ask before running a tool that writes). */
export interface ToolKind {
  readOnly: boolean;
  destructive: boolean;
  idempotent: boolean;
}

export const Kind = {
  Read: { readOnly: true, destructive: false, idempotent: true },
} as const satisfies Record<string, ToolKind>;

/** A tool: validated input in, content blocks out. */
export interface ToolDefinition {
  readonly name: ToolName;
  readonly description: string;
  readonly kind: ToolKind;
  readonly input: z.ZodObject;
  /** Validates `rawInput` and runs the tool. Throws on invalid input or mPG errors. */
  execute(context: ToolContext, rawInput: unknown): Promise<ToolContent[]>;
}

interface ToolSpec<Schema extends z.ZodObject> {
  name: ToolName;
  description: string;
  kind: ToolKind;
  input: Schema;
  run(context: ToolContext, input: z.output<Schema>): Promise<unknown>;
}

export function defineTool<Schema extends z.ZodObject>(spec: ToolSpec<Schema>): ToolDefinition {
  return {
    name: spec.name,
    description: spec.description,
    kind: spec.kind,
    input: spec.input,
    async execute(context, rawInput) {
      const parsed = spec.input.parse(rawInput);
      const result = await spec.run(context, parsed);
      return [{ type: 'text', text: limitResult(JSON.stringify(result)) }];
    },
  };
}

/**
 * The most characters of JSON a tool returns. Clients cut a tool result at about 25,000 tokens (roughly 100,000
 * characters), and a cut they make leaves the model without a word about what is missing.
 */
export const MAX_RESULT_CHARS = 80_000;

/**
 * A result longer than {@link MAX_RESULT_CHARS}, cut there, saying so and how to ask for less. The cut text sits
 * inside a JSON string, where quotes and backslashes take two characters, so it is sized to fit once escaped.
 */
export function limitResult(text: string): string {
  if (text.length <= MAX_RESULT_CHARS) return text;
  const wrap = (shown: number) =>
    JSON.stringify({
      truncated: true,
      total_chars: text.length,
      shown_chars: shown,
      note:
        'This result is longer than a client can usually take, so only its beginning is shown (`partial`, cut ' +
        'mid-way). Ask for less: a smaller `limit`, a narrower date range, or a filter.',
      partial: text.slice(0, shown),
    });
  let shown = MAX_RESULT_CHARS - 500;
  let out = wrap(shown);
  while (out.length > MAX_RESULT_CHARS) {
    shown -= out.length - MAX_RESULT_CHARS + 100;
    out = wrap(shown);
  }
  return out;
}
