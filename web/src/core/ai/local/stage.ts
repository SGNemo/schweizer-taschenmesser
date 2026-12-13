import { loadAiSchemas } from '@/core/ai/scope';
import { getPlatform } from '@/core/platform';
import { writableModules } from '../prompt';
import { activeTraining } from '../training/store';
import { exampleAnswer, pickTraining, PREFER_SIMILARITY, similarity } from '../training/pick';
import type { Training } from '../training/schema';
import type { LocalStage } from '../write/stages';
import { parseAnswer } from './answer';
import { findModelByFile } from './catalogue';
import { buildGrammar } from './grammar';
import { getLocalPrefs, recordLocalSpeed } from './prefs';
import { formatChat, systemPrompt, userMessage, withTraining } from './prompts/v1';
import { localStageReady, withLocalModel } from './state';

/** Longest answer the grammar allows is a few hundred tokens; 8 ops × ~50 tokens. */
const MAX_TOKENS = 480;

type TrainingRow = Training & { id?: string };

export interface LocalStageOptions {
  /** The training examples to draw from; default: the active rows of `_aiTraining`. */
  training?: () => Promise<readonly TrainingRow[]>;
  /** Leave this example out (the test run asks each example without its own answer). */
  exclude?: string;
}

/**
 * Stage 1 of the AI entry pipeline: the built-in model reads the sentence, forced by a grammar into
 * the same proposal format as the other stages. 0 tokens, nothing leaves the device. The user's most
 * similar training examples go along with the sentence. Any trouble (not loaded, invalid answer,
 * aborted) is `undefined`: the pipeline goes on to the next stage.
 */
export function createLocalStage(opts: LocalStageOptions = {}): LocalStage {
  const load = opts.training ?? (() => activeTraining());
  const readTraining = async (): Promise<readonly TrainingRow[]> => {
    try {
      return await load();
    } catch {
      return [];
    }
  };
  return {
    available: localStageReady,
    async prefers(text) {
      const rows = await readTraining();
      return rows.some(
        (r) => r.active && r.id !== opts.exclude && similarity(r.input, text) >= PREFER_SIMILARITY,
      );
    },
    async propose(text, ctx) {
      const entry = findModelByFile(getLocalPrefs().file);
      await loadAiSchemas(ctx.manifests);
      const writable = writableModules(ctx.manifests);
      if (!entry || writable.length === 0) return undefined;
      const picked = pickTraining(await readTraining(), text, writable, { exclude: opts.exclude });
      try {
        return await withLocalModel(
          undefined,
          async () => {
            if (ctx.signal?.aborted) return undefined;
            const prompt = formatChat(
              entry.template,
              systemPrompt(writable),
              withTraining(
                userMessage(text, ctx.today),
                picked.map((e) => ({ input: e.input, today: e.today, answer: exampleAnswer(e) })),
              ),
            );
            const result = await getPlatform().localModel.generate(
              { prompt, grammar: buildGrammar(writable), maxTokens: MAX_TOKENS },
              { signal: ctx.signal },
            );
            if (result.stop !== 'done') return undefined;
            recordLocalSpeed(entry.file, result);
            return parseAnswer(result.text);
          },
          ctx.signal,
        );
      } catch {
        return undefined;
      }
    },
  };
}
