/**
 * Runs one read tool call of the model on the device, against the visible set only, and turns the answer into short
 * text lines within the caps: at most `rows` rows and `maxChars` characters, the rest as a count („+ 34 weitere“).
 * A call outside the visible set, an unknown tool or an invalid input is a failed lookup, never a throw. Reads only;
 * nothing here writes or calls a provider.
 */
import { db as defaultDb, type TaschenmesserDB } from '@/core/db/db';
import { executeIntent } from '@/core/ai/query/executor';
import type { AiResult, ExecContext } from '@/core/ai/query/types';
import { AiQueryError } from '@/core/ai/query/types';
import { intentFromToolCall } from '@/core/ai/prompt';
import { searchText } from '@/core/ai/search/fulltext';
import { loadChatContext } from '@/core/modules/chatContext';
import { helpText } from './help';
import { openPath } from './open';
import { READ_TOOLS, type ReadTool } from './tools';
import { moduleSchemaText } from './upfront';
import { resultToText, type VisibleSet } from './visible';

/** Rows per lookup. */
export const LOOKUP_ROWS = 10;
/** Characters per lookup result. */
export const LOOKUP_CHARS = 2000;

/** One lookup as the caller (the chat's card) and the model see it. */
export interface Lookup {
  tool: string;
  /** Modules the lookup read from (empty for help and links). */
  modules: string[];
  /** The result text (or the neutral failure line). */
  text: string;
  /** Rows or lines left out by the caps. */
  more?: number;
  /** In-app path of an `open` link. */
  link?: string;
  failed?: true;
}

export interface LookupDeps {
  set: VisibleSet;
  today: string;
  database?: TaschenmesserDB;
  /** Row cap (default `LOOKUP_ROWS`). */
  rows?: number;
  /** Character cap of this result (default `LOOKUP_CHARS`). */
  maxChars?: number;
  /** `describe_module` lists the actions of these modules. */
  writable?: readonly string[];
  /** The chat's switches per `chatContext` module (`thread.contextOptions`). */
  options?: Readonly<Record<string, readonly string[]>>;
}

export interface ToolCall {
  name: string;
  input: unknown;
}

/** Neutral line for the model; the code only, never a value the call carried. */
export const failed = (tool: string, modules: string[], reason: string): Lookup => ({
  tool,
  modules,
  text: `Nachschlagen nicht möglich (${reason}).`,
  failed: true,
});

const isReadTool = (name: string): name is ReadTool =>
  (READ_TOOLS as readonly string[]).includes(name);

const field = (input: unknown, key: string): string | undefined => {
  const v = (input as Record<string, unknown> | null)?.[key];
  return typeof v === 'string' ? v.trim() : undefined;
};

/**
 * Cuts `text` to `maxChars`, whole lines first; dropped lines are added to `more` and named on a last line.
 * Pure.
 */
export function capText(text: string, maxChars: number, more = 0): { text: string; more?: number } {
  const suffix = (n: number) => `+ ${n} weitere`;
  const lines = text.split('\n');
  const fits = (kept: string[], n: number) =>
    [...kept, ...(n > 0 ? [suffix(n)] : [])].join('\n').length <= maxChars;
  if (fits(lines, more)) {
    return more > 0 ? { text: `${text}\n${suffix(more)}`, more } : { text };
  }
  let kept = lines;
  let dropped = more;
  while (kept.length > 1 && !fits(kept, dropped)) {
    kept = kept.slice(0, -1);
    dropped += 1;
  }
  let body = kept.join('\n');
  const tail = dropped > 0 ? `\n${suffix(dropped)}` : '';
  if (body.length + tail.length > maxChars) {
    body = `${body.slice(0, Math.max(0, maxChars - tail.length - 2))} …`;
  }
  return { text: `${body}${tail}`, ...(dropped > 0 ? { more: dropped } : {}) };
}

/** Caps the rows of a result and returns how many were left out. */
function capResult(result: AiResult, rows: number): { result: AiResult; more: number } {
  if (result.kind === 'rows') {
    const shown = result.rows.slice(0, rows);
    return { result: { ...result, rows: shown }, more: Math.max(0, result.total - shown.length) };
  }
  if (result.kind === 'agenda') {
    const shown = result.items.slice(0, rows);
    return { result: { ...result, items: shown }, more: result.items.length - shown.length };
  }
  if (result.kind === 'computed') {
    const shown = result.lines.slice(0, rows);
    return { result: { ...result, lines: shown }, more: result.lines.length - shown.length };
  }
  return { result, more: 0 };
}

function done(
  tool: string,
  modules: string[],
  raw: string,
  more: number,
  maxChars: number,
): Lookup {
  const text = raw.trim() || 'Nichts gefunden.';
  return { tool, modules, ...capText(text, maxChars, more) };
}

/** Runs one read tool call. Never throws for anything the model sent. */
export async function runLookup(call: ToolCall, deps: LookupDeps): Promise<Lookup> {
  const rows = deps.rows ?? LOOKUP_ROWS;
  const maxChars = deps.maxChars ?? LOOKUP_CHARS;
  const { set } = deps;
  const queryIds = set.query.map((m) => m.id);
  if (!isReadTool(call.name)) return failed(call.name, [], 'unknown-tool');
  const ctx: ExecContext = {
    // The visible query modules are all the executor, the agenda and the search may know.
    manifests: set.query,
    known: set.query,
    database: deps.database ?? defaultDb,
    today: deps.today,
    // Computed views that fold in other modules read only from the visible ones.
    visible: set.ids,
  };
  try {
    switch (call.name) {
      case 'run_query': {
        const raw = (call.input ?? {}) as Record<string, unknown>;
        const given = typeof raw.limit === 'number' ? raw.limit : rows;
        const intent = intentFromToolCall({
          name: call.name,
          input: { ...raw, limit: Math.min(Math.max(1, Math.floor(given)), rows) },
        });
        const module = intent.type === 'query' ? intent.query.module : '';
        if (!queryIds.includes(module.trim().toLowerCase()))
          return failed(call.name, [], 'not-visible');
        const capped = capResult(await executeIntent(intent, ctx), rows);
        return done(
          call.name,
          [module.trim().toLowerCase()],
          resultToText(capped.result),
          capped.more,
          maxChars,
        );
      }
      case 'show_agenda': {
        const intent = intentFromToolCall(call);
        if (intent.type !== 'agenda') return failed(call.name, [], 'invalid-input');
        const sources = intent.agenda.sources?.map((s) => s.trim().toLowerCase()) ?? queryIds;
        if (sources.some((s) => !queryIds.includes(s))) return failed(call.name, [], 'not-visible');
        if (queryIds.length === 0) return failed(call.name, [], 'not-visible');
        const capped = capResult(await executeIntent(intent, ctx), rows);
        return done(call.name, sources, resultToText(capped.result), capped.more, maxChars);
      }
      case 'run_computed': {
        const intent = intentFromToolCall(call);
        if (intent.type !== 'computed') return failed(call.name, [], 'invalid-input');
        const module = intent.module.trim().toLowerCase();
        if (!queryIds.includes(module)) return failed(call.name, [], 'not-visible');
        const capped = capResult(await executeIntent(intent, ctx), rows);
        return done(call.name, [module], resultToText(capped.result), capped.more, maxChars);
      }
      case 'search': {
        const text = field(call.input, 'text');
        if (!text || text.length > 200) return failed(call.name, [], 'invalid-input');
        if (queryIds.length === 0) return failed(call.name, [], 'not-visible');
        const capped = capResult(await searchText(text, ctx), rows);
        return done(call.name, queryIds, resultToText(capped.result), capped.more, maxChars);
      }
      case 'describe_module': {
        const id = field(call.input, 'module')?.toLowerCase();
        const m = set.query.find((q) => q.id === id);
        if (!m) return failed(call.name, [], 'not-visible');
        const text = moduleSchemaText(m, deps.writable?.includes(m.id) ?? false);
        return done(call.name, [m.id], text, 0, maxChars);
      }
      case 'module_context': {
        const id = field(call.input, 'module')?.toLowerCase();
        const m = set.context.find((c) => c.id === id);
        if (!m) return failed(call.name, [], 'not-visible');
        const source = await loadChatContext(m);
        if (!source) return failed(call.name, [m.id], 'unavailable');
        const own = new Set((source.options ?? []).map((o) => o.id));
        // Only switches the module knows: a synced or old value can switch nothing else on.
        const options = (deps.options?.[m.id] ?? []).filter((o) => own.has(o));
        const built = await source.build({
          today: deps.today,
          options,
          budget: maxChars,
          visible: set.ids,
        });
        return done(call.name, [m.id], built?.text ?? '', 0, maxChars);
      }
      case 'app_help': {
        const text = helpText(field(call.input, 'topic') ?? '');
        if (!text) return failed(call.name, [], 'unknown-topic');
        return done(call.name, [], text, 0, maxChars);
      }
      case 'open': {
        const path = openPath(field(call.input, 'target') ?? '', set);
        if (!path) return failed(call.name, [], 'unknown-target');
        return { tool: call.name, modules: [], text: `Link: ${path}`, link: path };
      }
    }
  } catch (e) {
    if (e instanceof AiQueryError) return failed(call.name, [], e.code);
    return failed(
      call.name,
      [],
      e instanceof Error && e.name === 'InvalidModelAnswer' ? 'invalid-input' : 'error',
    );
  }
}
