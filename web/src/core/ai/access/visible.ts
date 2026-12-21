/**
 * The visible set of a chat: the modules the AI may see in it. Active modules that have a loaded `aiSchema` or a
 * `contributions.chatContext`, intersected with the chat's ids, never an id in `CHAT_CONTEXT_NEVER` (the vault).
 * Everything of the chat tool layer (prompt text, tool enums, executor whitelist, search, agenda, module context)
 * works on this set only. Also home of the chat's shared context helpers (result text, budgets).
 */
import { LOCAL_CONTEXT_TOKENS } from '@/core/ai/local/state';
import type { AiResult } from '@/core/ai/query/types';
import { aiModules, loadAiSchemas, type AiModule } from '@/core/ai/scope';
import { chatContextManifests } from '@/core/modules/chatContext';
import { CHAT_CONTEXT_NEVER } from '@/core/modules/chatContextNever';
import type { ModuleManifest } from '@/core/modules/types';

/** Which engine answers: the built-in local model or the configured providers (router). */
export type AccessEngine = 'router' | 'local';

/** Longest answer of the query layer in characters (about 700 tokens). */
export const MAX_CONTEXT_CHARS = 2000;

/** Characters a module's chat context may take with a cloud engine (about 2 300 tokens). */
export const CLOUD_CONTEXT_CHARS = 8000;
/** Output limit of a local answer while a module with answer instructions is attached (a plan is longer). */
export const MAX_TOKENS_LOCAL_CONTEXT = 1200;
/** Tokens kept for the system prompt, the instructions, the question and a short history. */
const LOCAL_RESERVE_TOKENS = 1100;
/** Characters per token, counted low (German text, numbers): the budget must fit. */
const LOCAL_CHARS_PER_TOKEN = 2.5;
/** With the local model: its context window, output limit and reserve taken off (about 4 500). */
export const LOCAL_CONTEXT_CHARS = Math.floor(
  (LOCAL_CONTEXT_TOKENS - MAX_TOKENS_LOCAL_CONTEXT - LOCAL_RESERVE_TOKENS) * LOCAL_CHARS_PER_TOKEN,
);

/** Modules a chat may offer for context: enabled and with an `aiSchema`, or with a `chatContext`; never the vault. */
export function contextModules(manifests: readonly ModuleManifest[]): ModuleManifest[] {
  const query = aiModules(manifests);
  const extra = chatContextManifests(manifests).filter((m) => !query.some((q) => q.id === m.id));
  return [...query, ...extra].filter((m) => !CHAT_CONTEXT_NEVER.includes(m.id));
}

/** Characters the `chatContext` parts of one message may take together: cloud 8 000, local `LOCAL_CONTEXT_CHARS`. */
export function chatContextBudget(engine: AccessEngine): number {
  return engine === 'router' ? CLOUD_CONTEXT_CHARS : LOCAL_CONTEXT_CHARS;
}

export function resultToText(result: AiResult): string {
  switch (result.kind) {
    case 'rows':
      return [
        `${result.heading} (${result.total})`,
        ...result.rows.map(
          (r) =>
            `- ${r.title}${r.fields.length ? ` · ${r.fields.map((f) => `${f.label}: ${f.value}`).join(', ')}` : ''}`,
        ),
      ].join('\n');
    case 'aggregate':
      return `${result.heading}: ${result.value}${result.note ? ` (${result.note})` : ''}`;
    case 'agenda':
      return [
        `${result.from} bis ${result.to}`,
        ...result.items.map((i) => `- ${i.date} ${i.title}`),
      ].join('\n');
    case 'computed':
      return [result.title, ...result.lines.map((l) => `- ${l.label}: ${l.value}`)].join('\n');
    case 'message':
      return result.text;
    default:
      return ''; // proposals are never context
  }
}

/** What a chat's AI may see. */
export interface VisibleSet {
  /** Ids of every visible module (query and context ones), in registry order. */
  ids: readonly string[];
  /** Every visible module. */
  manifests: readonly ModuleManifest[];
  /** Visible modules with a loaded `aiSchema` (run_query, agenda, computed, search, describe_module). */
  query: readonly AiModule[];
  /** Visible modules with a `chatContext` (module_context). */
  context: readonly ModuleManifest[];
}

/** The visible set from active manifests whose schemas are already loaded (see `visibleSet`). */
export function visibleFrom(
  active: readonly ModuleManifest[],
  chatIds: readonly string[],
): VisibleSet {
  const wanted = new Set(chatIds.filter((id) => !CHAT_CONTEXT_NEVER.includes(id)));
  const offered = new Set(contextModules(active).map((m) => m.id));
  const ordered = active.filter((m) => offered.has(m.id) && wanted.has(m.id));
  return {
    ids: ordered.map((m) => m.id),
    manifests: ordered,
    query: aiModules(ordered),
    context: chatContextManifests(ordered),
  };
}

/** The visible set of a chat: loads the schemas of the active modules first. */
export async function visibleSet(
  active: readonly ModuleManifest[],
  chatIds: readonly string[],
): Promise<VisibleSet> {
  await loadAiSchemas(active);
  return visibleFrom(active, chatIds);
}

/** No module visible (a new chat). */
export const EMPTY_SET: VisibleSet = { ids: [], manifests: [], query: [], context: [] };
