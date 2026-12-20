/**
 * The local model's lookup flow in a chat (`core/ai/access/loop.ts` calls it when the engine is local; concept
 * `docs/features/ai-app-access.md` §4). The built-in model has no native tools and 4 096 tokens, so instead of the
 * cloud loop a question takes at most two small grammar-bound steps before the answer:
 *
 * 1. `pick` – the index of the visible modules and the question; the model names one module or `none`. Skipped when
 *    only one module with collections is visible.
 * 2. `call` – that module's schema alone and the question; the model writes one read call (`run_query`,
 *    `run_computed`, `search` or `none`). A `chatContext`-only module needs no model here: its call is
 *    `module_context`.
 *
 * The plan is one lookup at most; the loop runs it (5 rows) and asks the model once more for the answer, offering no
 * tools. Nothing leaves the device and nothing is written: the planner only reads the visible set's names and
 * schemas, never an entry. Any trouble (no model, an answer outside the grammar, aborted) ends in `answer` without
 * data, never in a cloud call.
 */
import { moduleSchemaText, indexLine } from '@/core/ai/access/upfront';
import type { ToolCall } from '@/core/ai/access/lookups';
import type { VisibleSet } from '@/core/ai/access/visible';
import { buildUserMessage } from '@/core/ai/prompt';
import { getPlatform } from '@/core/platform';
import { findModelByFile } from './catalogue';
import { getLocalPrefs } from './prefs';
import {
  buildCallGrammar,
  buildPickGrammar,
  CALL_MAX_TOKENS,
  callSystemPrompt,
  NONE,
  parseCall,
  parsePick,
  PICK_MAX_TOKENS,
  pickSystemPrompt,
  questionWords,
} from './prompts/lookup';
import { formatChat } from './prompts/v1';
import { withLocalModel } from './state';

/** Rows of the one local lookup (the cloud loop takes 10). */
export const LOCAL_LOOKUP_ROWS = 5;

/** Why a plan answers without data. */
export type NoLookup =
  /** No module is visible in the chat. */
  | 'nothing-visible'
  /** The model found that no module's data is needed. */
  | 'no-lookup'
  /** The model could not answer (none loaded, an invalid answer, aborted). */
  | 'no-model';

export type LookupPlan =
  /** Run the ordinary loop (not the local flow). */
  | { kind: 'none' }
  | { kind: 'answer'; reason: NoLookup }
  | { kind: 'lookup'; call: ToolCall; module: string };

/** One grammar-bound request to the local model; `undefined` = no answer. */
export interface LocalGenerateRequest {
  system: string;
  user: string;
  grammar: string;
  maxTokens: number;
}
export type LocalGenerate = (
  req: LocalGenerateRequest,
  signal?: AbortSignal,
) => Promise<string | undefined>;

export interface LookupPlanInput {
  question: string;
  set: VisibleSet;
  today: string;
  /** The model call; default: the built-in model (`generateLocal`). */
  generate?: LocalGenerate;
  signal?: AbortSignal;
}

/** The built-in model with the chosen file's template, greedy, in its own section (`withLocalModel`). */
export const generateLocal: LocalGenerate = async (req, signal) => {
  const entry = findModelByFile(getLocalPrefs().file);
  if (!entry || signal?.aborted) return undefined;
  try {
    return await withLocalModel(
      entry.file,
      async () => {
        if (signal?.aborted) return undefined;
        const result = await getPlatform().localModel.generate(
          {
            prompt: formatChat(entry.template, req.system, req.user),
            grammar: req.grammar,
            maxTokens: req.maxTokens,
          },
          { signal },
        );
        return result.stop === 'done' ? result.text : undefined;
      },
      signal,
    );
  } catch {
    return undefined;
  }
};

const noModel: LookupPlan = { kind: 'answer', reason: 'no-model' };

/** The plan for a question: at most one lookup, chosen in at most two model steps. */
export async function planLookups(input: LookupPlanInput): Promise<LookupPlan> {
  const { set, signal } = input;
  const generate = input.generate ?? generateLocal;
  const user = buildUserMessage(input.question, input.today);
  if (set.ids.length === 0) return { kind: 'answer', reason: 'nothing-visible' };

  // Step 1: which module. The index is the modules' own descriptions, never an entry. Skipped for one query module
  // (its call step can answer `none`); a chatContext-only module has no such step, so the pick decides `none`.
  let id: string | undefined =
    set.ids.length === 1 && set.query.some((m) => m.id === set.ids[0]) ? set.ids[0] : undefined;
  if (!id) {
    const index = set.manifests.map(indexLine).join('\n');
    const text = await generate(
      {
        system: pickSystemPrompt(index),
        user,
        grammar: buildPickGrammar(set.ids),
        maxTokens: PICK_MAX_TOKENS,
      },
      signal,
    );
    const picked = text === undefined ? undefined : parsePick(text, set.ids);
    if (!picked || signal?.aborted) return noModel;
    if (picked === NONE) return { kind: 'answer', reason: 'no-lookup' };
    id = picked;
  }

  // Step 2: one call. A module with collections is asked with its own schema; a chatContext-only one is read whole.
  const query = set.query.find((m) => m.id === id);
  if (!query) {
    return set.context.some((m) => m.id === id)
      ? { kind: 'lookup', call: { name: 'module_context', input: { module: id } }, module: id }
      : noModel;
  }
  const text = await generate(
    {
      system: callSystemPrompt(query, moduleSchemaText(query)),
      user,
      grammar: buildCallGrammar(query, questionWords(input.question)),
      maxTokens: CALL_MAX_TOKENS,
    },
    signal,
  );
  const call = text === undefined ? undefined : parseCall(text, query);
  if (!call || signal?.aborted) return noModel;
  if (call === NONE) return { kind: 'answer', reason: 'no-lookup' };
  return { kind: 'lookup', call, module: query.id };
}
