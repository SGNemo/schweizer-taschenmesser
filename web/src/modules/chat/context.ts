/**
 * The rule-based attachment of a chat question: data of the modules visible in this chat as the answer of the local
 * query layer (rules only – no model, no tokens), turned into short text, plus the text of each visible
 * `chatContext` module (the planner), built by the module itself within a character budget. New questions no longer
 * take it along (local and router chats look data up through the access layer, `access.ts`); it stays for the
 * privacy pins that build it (`core/ai/privacy.test.ts`, `chatContextAttach.test.ts`). The visible ids reach every reader, so nothing outside the set is read (also not
 * by the planner's board or a computed view). Never `accounts` (refused by id here and in `core/modules/chatContext`). */
import { runLookup, type ToolCall } from '@/core/ai/access/lookups';
import {
  chatContextBudget,
  MAX_CONTEXT_CHARS,
  visibleFrom,
  type VisibleSet,
} from '@/core/ai/access/visible';
import { parseIntent } from '@/core/ai/intent/parser';
import { loadAiSchemas } from '@/core/ai/scope';
import { loadChatContext } from '@/core/modules/chatContext';
import type { ModuleManifest } from '@/core/modules/types';
import type { ChatEngine } from './schema';

// Moved to the chat tool layer (`core/ai/access/visible.ts`); kept here so every chat import stays as it was.
export {
  chatContextBudget,
  CLOUD_CONTEXT_CHARS,
  contextModules,
  LOCAL_CONTEXT_CHARS,
  MAX_CONTEXT_CHARS,
  MAX_TOKENS_LOCAL_CONTEXT,
  resultToText,
} from '@/core/ai/access/visible';

export interface ContextDeps {
  manifests: readonly ModuleManifest[];
  known: readonly ModuleManifest[];
  today: string;
}

/** Rows of the query layer's answer (its own default limit). */
const CONTEXT_ROWS = 20;
/** The longest search text the lookup runner takes. */
const SEARCH_CHARS = 200;

/** The rule parser's reading of a question as one read call of the lookup runner (a search when nothing matched). */
function callOf(question: string, today: string): ToolCall {
  const parsed = parseIntent(question, { today });
  if (parsed.kind === 'intent') {
    const intent = parsed.intent;
    if (intent.type === 'query') return { name: 'run_query', input: intent.query };
    if (intent.type === 'agenda') return { name: 'show_agenda', input: intent.agenda };
    if (intent.type === 'computed') {
      const { type: _type, ...input } = intent;
      return { name: 'run_computed', input };
    }
  }
  return { name: 'search', input: { text: question.slice(0, SEARCH_CHARS) } };
}

/**
 * Local answer to the question from the visible set only (the query layer: modules with an `aiSchema`, rules only,
 * no model); `undefined` when nothing matched. The visible ids reach the executor, so computed views that fold in
 * other modules (the finance balance) read only from them. Never calls a provider and never writes.
 */
async function contextOf(
  question: string,
  set: VisibleSet,
  today: string,
): Promise<string | undefined> {
  if (set.query.length === 0) return undefined;
  const q = question.trim();
  if (!q) return undefined;
  const lookup = await runLookup(callOf(q, today), {
    set,
    today,
    rows: CONTEXT_ROWS,
    maxChars: MAX_CONTEXT_CHARS,
  });
  if (lookup.failed) return undefined;
  const text = lookup.text.trim();
  return text || undefined;
}

/** The visible set of `allowed` among `manifests` (schemas loaded first). */
async function setOf(
  allowed: readonly string[],
  deps: Pick<ContextDeps, 'manifests' | 'known'>,
): Promise<VisibleSet> {
  await loadAiSchemas([...deps.manifests, ...deps.known]);
  return visibleFrom(deps.manifests, allowed);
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
  return contextOf(question, await setOf(allowed, deps), deps.today);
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
  const set = await setOf(allowed, deps);
  const query = await contextOf(question, set, deps.today);
  if (query) parts.push(query);
  // `visibleFrom` never holds the vault (`CHAT_CONTEXT_NEVER`), whatever `allowed` says.
  const sources = set.context;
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
        built = await source.build({ today: deps.today, options, budget: share, visible: set.ids });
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
