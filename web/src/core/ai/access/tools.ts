/**
 * Tool definitions of the chat tool layer for one visible set. The read tools of the palette assistant
 * (`run_query`, `show_agenda`, `run_computed`, shapes from `core/ai/prompt.ts` `buildTools`) with module enums of the
 * visible query modules, plus `search`, `module_context`, `describe_module`, `app_help` and `open`; `propose_actions`
 * only for a chat that may write. A tool whose module enum would be empty is left out.
 */
import { buildTools } from '@/core/ai/prompt';
import type { ToolDef } from '@/core/ai/providers/types';
import type { AiModule } from '@/core/ai/scope';
import { HELP_TOPIC_IDS } from './help';
import type { VisibleSet } from './visible';

/** The read tools the layer runs itself (`lookups.ts`). */
export const READ_TOOLS = [
  'run_query',
  'show_agenda',
  'run_computed',
  'search',
  'module_context',
  'describe_module',
  'app_help',
  'open',
] as const;
export type ReadTool = (typeof READ_TOOLS)[number];

export const WRITE_TOOL = 'propose_actions';

const stringEnum = (values: readonly string[]) => ({ type: 'string', enum: [...values] });

export interface ToolOptions {
  /** Modules `propose_actions` may name; empty or absent = the tool is not offered. */
  writable?: readonly AiModule[];
  /** The schema is not inline: offer `describe_module`. */
  describe?: boolean;
}

export function buildAccessTools(set: VisibleSet, opts: ToolOptions = {}): ToolDef[] {
  const writable = opts.writable ?? [];
  const tools: ToolDef[] = [];
  if (set.query.length > 0) {
    // `off` keeps the older `create_entry` out; writes come only through `propose_actions`.
    const base = buildTools(
      set.query,
      writable.length > 0 ? { writable } : { writable: [], off: true },
    );
    tools.push(...base.filter((t) => t.name !== WRITE_TOOL));
    tools.push({
      name: 'search',
      description:
        'Full-text search over the entries of the visible modules (titles and short fields).',
      input_schema: {
        type: 'object',
        properties: { text: { type: 'string', description: 'A few words' } },
        required: ['text'],
      },
    });
    if (opts.describe) {
      tools.push({
        name: 'describe_module',
        description:
          "A module's collections, fields, computed views (and actions). Call it before querying a module.",
        input_schema: {
          type: 'object',
          properties: { module: stringEnum(set.query.map((m) => m.id)) },
          required: ['module'],
        },
      });
    }
    const write = base.find((t) => t.name === WRITE_TOOL);
    if (write) tools.push(write);
  }
  if (set.context.length > 0) {
    tools.push({
      name: 'module_context',
      description: "A module's own summary of its data (e.g. the planner's next days).",
      input_schema: {
        type: 'object',
        properties: { module: stringEnum(set.context.map((m) => m.id)) },
        required: ['module'],
      },
    });
  }
  tools.push(
    {
      name: 'app_help',
      description: 'Fixed help about how the app works (no user data).',
      input_schema: {
        type: 'object',
        properties: { topic: stringEnum(HELP_TOPIC_IDS) },
        required: ['topic'],
      },
    },
    {
      name: 'open',
      description:
        'A link the person can tap: a nemo:// address (nemo://settings/<slug>, nemo://library[/<module>], nemo://tools[/<tool>]) or a visible module id.',
      input_schema: {
        type: 'object',
        properties: { target: { type: 'string' } },
        required: ['target'],
      },
    },
  );
  return tools;
}
