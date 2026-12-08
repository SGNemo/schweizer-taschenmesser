/**
 * Compare 2–3 models and ask them all one trial question: one after another, never in parallel
 * (one worker: the built-in models share one runtime and one loaded model at a time).
 */
import type { ProviderEntry } from '@/core/ai/config';
import type { CatalogueModel } from '@/core/ai/local/catalogue';
import type { LocalChatModel } from '@/core/ai/local/own';
import { recordLocalSpeed } from '@/core/ai/local/prefs';
import { formatChat } from '@/core/ai/local/prompts/v1';
import { withLocalModel } from '@/core/ai/local/state';
import { createOllamaProvider } from '@/core/ai/providers/ollama';
import { getPlatform } from '@/core/platform';

/** Most models side by side: three columns still fit a laptop screen. */
export const MAX_COMPARE = 3;

/** The answer is a sample, not a task: short enough that three models finish in a minute on a CPU. */
export const TRIAL_MAX_TOKENS = 256;

export type CompareItem =
  | { kind: 'builtin'; key: string; model: CatalogueModel; installed: boolean }
  /** An own GGUF file with a template (only those can be picked): always installed. */
  | { kind: 'own'; key: string; model: LocalChatModel }
  | { kind: 'ollama'; key: string; entry: ProviderEntry; model: string };

export const builtinKey = (id: string): string => `builtin:${id}`;
export const ollamaKey = (model: string): string => `ollama:${model}`;
export const ownKey = (file: string): string => `own:${file}`;

/** Adds or removes `key`; adding beyond `MAX_COMPARE` changes nothing. */
export function toggleKey(keys: readonly string[], key: string, on: boolean): string[] {
  if (!on) return keys.filter((k) => k !== key);
  if (keys.includes(key) || keys.length >= MAX_COMPARE) return [...keys];
  return [...keys, key];
}

export type TrialState =
  | { state: 'waiting' }
  | { state: 'running'; text: string }
  | { state: 'done'; text: string; ms: number; tokensPerSecond?: number }
  | { state: 'failed' }
  | { state: 'cancelled' }
  | { state: 'skipped' };

export interface TrialAnswer {
  text: string;
  generatedTokens: number;
  /** Time spent writing the answer (ms); without it the speed is taken over the whole wait. */
  generateMs?: number;
}

export interface TrialDeps {
  builtin(
    model: LocalChatModel,
    system: string,
    question: string,
    signal: AbortSignal,
    onToken: (piece: string) => void,
  ): Promise<TrialAnswer | undefined>;
  ollama(
    entry: ProviderEntry,
    model: string,
    system: string,
    question: string,
    signal: AbortSignal,
    onToken: (piece: string) => void,
  ): Promise<TrialAnswer>;
  /** Milliseconds, only for durations. */
  clock(): number;
}

export function defaultTrialDeps(): TrialDeps {
  return {
    async builtin(model, system, question, signal, onToken) {
      // Load + generate in one serialized section: the next model is loaded only after this answer.
      return withLocalModel(
        model.file,
        async () => {
          const result = await getPlatform().localModel.generate(
            { prompt: formatChat(model.template, system, question), maxTokens: TRIAL_MAX_TOKENS },
            { signal, onToken },
          );
          if (result.stop === 'cancelled') return undefined;
          recordLocalSpeed(model.file, result);
          return {
            text: result.text,
            generatedTokens: result.generatedTokens,
            generateMs: result.generateMs,
          };
        },
        signal,
        true, // "Allen stellen" asks for these models: load them even with "Automatisch laden" off
      );
    },
    async ollama(entry, model, system, question, signal, onToken) {
      const provider = createOllamaProvider({ id: entry.id, baseUrl: entry.baseUrl, model });
      const result = await provider.complete({
        system,
        user: question,
        tools: [],
        maxTokens: TRIAL_MAX_TOKENS,
        signal,
        onToken,
      });
      return { text: result.text, generatedTokens: result.usage.outputTokens };
    },
    clock: () => performance.now(),
  };
}

/** Tokens per second, one decimal; `undefined` when the run says too little. */
function speedOf(answer: TrialAnswer, wallMs: number): number | undefined {
  const ms = answer.generateMs && answer.generateMs > 0 ? answer.generateMs : wallMs;
  if (answer.generatedTokens <= 0 || ms <= 0) return undefined;
  const tps = Math.round((answer.generatedTokens / ms) * 10_000) / 10;
  return Number.isFinite(tps) && tps > 0 ? tps : undefined;
}

/**
 * Asks every installed item the same question, in order, reporting each item's state as it goes.
 * Items that are not installed are `skipped`; after an abort the rest are `cancelled`.
 */
export async function runTrial(
  items: readonly CompareItem[],
  question: string,
  system: string,
  signal: AbortSignal,
  report: (key: string, state: TrialState) => void,
  deps: TrialDeps = defaultTrialDeps(),
): Promise<void> {
  const runnable = (x: CompareItem) => x.kind !== 'builtin' || x.installed;
  for (const item of items)
    report(item.key, runnable(item) ? { state: 'waiting' } : { state: 'skipped' });
  for (const item of items) {
    if (!runnable(item)) continue;
    if (signal.aborted) {
      report(item.key, { state: 'cancelled' });
      continue;
    }
    let text = '';
    report(item.key, { state: 'running', text });
    const onToken = (piece: string) => {
      text += piece;
      report(item.key, { state: 'running', text });
    };
    const started = deps.clock();
    try {
      const answer =
        item.kind === 'ollama'
          ? await deps.ollama(item.entry, item.model, system, question, signal, onToken)
          : await deps.builtin(item.model, system, question, signal, onToken);
      const ms = deps.clock() - started;
      if (signal.aborted) report(item.key, { state: 'cancelled' });
      else if (!answer || !answer.text.trim()) report(item.key, { state: 'failed' });
      else
        report(item.key, {
          state: 'done',
          text: answer.text.trim(),
          ms,
          tokensPerSecond: speedOf(answer, ms),
        });
    } catch {
      report(item.key, signal.aborted ? { state: 'cancelled' } : { state: 'failed' });
    }
  }
}
