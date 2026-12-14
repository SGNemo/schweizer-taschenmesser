/**
 * Optional context for a question: data of modules the user allowed for this chat. It is the
 * answer of the local query layer (rules only – no model, no tokens) to the question, turned into
 * short text. The user sees exactly this text before it is sent; with a cloud engine it is part of
 * the message, with the local model it stays on the device. The password vault never takes part
 * (modules without `aiSchema` do not exist for the assistant).
 *
 * Modules without `aiSchema` may still offer their data as chat context (`contributions.chatContext`, the planner):
 * only for a chat the person attached them to, built by the module itself within a character budget, shown in the
 * same preview before sending. Never `accounts` (refused by id here and in `core/modules/chatContext`).
 */
import { ask } from '@/core/ai/assistant';
import { LOCAL_CONTEXT_TOKENS } from '@/core/ai/local/state';
import { aiModules, loadAiSchemas } from '@/core/ai/scope';
import type { AiResult } from '@/core/ai/query/types';
import {
  CHAT_CONTEXT_NEVER,
  chatContextManifests,
  loadChatContext,
} from '@/core/modules/chatContext';
import type { ModuleManifest } from '@/core/modules/types';
import type { ChatEngine } from './schema';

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
export function chatContextBudget(engine: ChatEngine): number {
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

export interface ContextDeps {
  manifests: readonly ModuleManifest[];
  known: readonly ModuleManifest[];
  today: string;
}

/**
 * Local answer to the question from the allowed modules only (the query layer: modules with an `aiSchema`);
 * `undefined` when nothing matched. Never calls a provider and never writes.
 */
export async function buildContext(
  question: string,
  allowed: readonly string[],
  deps: ContextDeps,
): Promise<string | undefined> {
  await loadAiSchemas(deps.manifests);
  const manifests = aiModules(deps.manifests).filter(
    (m) => allowed.includes(m.id) && !CHAT_CONTEXT_NEVER.includes(m.id),
  );
  if (manifests.length === 0) return undefined;
  const response = await ask(question, {
    manifests,
    known: manifests,
    today: deps.today,
    provider: undefined,
  });
  if (!response.ok) return undefined;
  const text = resultToText(response.result).trim();
  if (!text) return undefined;
  return text.length > MAX_CONTEXT_CHARS ? `${text.slice(0, MAX_CONTEXT_CHARS)} …` : text;
}

/** What a message carries: the text shown in the preview (and sent as is) and what did not fit. */
export interface Attachment {
  text: string;
  /** Per module, what its budget left out („12 Dinge aus „Nächste Wochen““). */
  dropped: string[];
  /** Names of modules whose data could not be built just now (shown as such, never as „nothing found“). */
  failed: string[];
}

export interface AttachmentDeps extends ContextDeps {
  engine: ChatEngine;
  /** The chat's switches per module (`thread.contextOptions`). */
  options?: Readonly<Record<string, readonly string[]>>;
}

/**
 * The whole attachment of a question: the query layer's answer (at most `MAX_CONTEXT_CHARS`), then the text of each
 * allowed `chatContext` module, built by the module within its share of `chatContextBudget`. `undefined` when there is
 * nothing and nothing failed. Never calls a provider and never writes.
 */
export async function buildAttachment(
  question: string,
  allowed: readonly string[],
  deps: AttachmentDeps,
): Promise<Attachment | undefined> {
  const parts: string[] = [];
  const dropped: string[] = [];
  const failed: string[] = [];
  const query = await buildContext(question, allowed, deps);
  if (query) parts.push(query);
  const sources = chatContextManifests(deps.manifests).filter(
    (m) => allowed.includes(m.id) && !CHAT_CONTEXT_NEVER.includes(m.id),
  );
  if (sources.length > 0) {
    const share = Math.floor(chatContextBudget(deps.engine) / sources.length);
    for (const m of sources) {
      const source = await loadChatContext(m);
      if (!source) continue;
      const own = new Set((source.options ?? []).map((o) => o.id));
      // Only switches the module knows: a synced or old value can switch nothing else on.
      const options = (deps.options?.[m.id] ?? []).filter((id) => own.has(id));
      let built: Awaited<ReturnType<typeof source.build>>;
      try {
        built = await source.build({ today: deps.today, options, budget: share });
      } catch {
        failed.push(m.name);
        continue;
      }
      const text = built?.text.trim();
      if (!text) continue;
      // The module's own text must keep to its share; one that does not is cut here.
      parts.push(text.length > share ? `${text.slice(0, share)} …` : text);
      if (built?.dropped) dropped.push(built.dropped);
    }
  }
  if (parts.length === 0 && failed.length === 0) return undefined;
  return { text: parts.join('\n\n'), dropped, failed };
}
