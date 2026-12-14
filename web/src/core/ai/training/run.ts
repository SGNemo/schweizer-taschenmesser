/**
 * The training ground's test run: every active example is asked of the built-in model the way a new,
 * similar sentence would be – with the other examples, never with its own answer – and compared with
 * what the user taught. Nothing is written; nothing leaves the device.
 */
import { loadAiSchemas } from '@/core/ai/scope';
import type { TaschenmesserDB } from '@/core/db/db';
import type { ModuleManifest } from '@/core/modules/types';
import { createLocalStage } from '../local/stage';
import { writableModules } from '../prompt';
import type { WriteProposal } from '../write/types';
import { fitsModules, scoreTraining, type TrainingOutcome } from './pick';
import type { StoredTraining } from './store';

export interface TrainingResult {
  id: string;
  outcome: TrainingOutcome;
  proposal?: WriteProposal;
}

export async function runTraining(
  examples: readonly StoredTraining[],
  ctx: {
    manifests: readonly ModuleManifest[];
    database: TaschenmesserDB;
    signal?: AbortSignal;
    onResult?: (r: TrainingResult, done: number, total: number) => void;
  },
): Promise<TrainingResult[]> {
  await loadAiSchemas(ctx.manifests);
  const writable = writableModules(ctx.manifests);
  const todo = examples.filter((e) => e.active && fitsModules(e, writable));
  const results: TrainingResult[] = [];
  for (const e of todo) {
    if (ctx.signal?.aborted) break;
    const stage = createLocalStage({ training: async () => examples, exclude: e.id });
    const proposal = await stage.propose(e.input, {
      manifests: writable,
      today: e.today,
      database: ctx.database,
      signal: ctx.signal,
    });
    const r: TrainingResult = {
      id: e.id,
      outcome: scoreTraining(e, proposal),
      ...(proposal ? { proposal } : {}),
    };
    results.push(r);
    ctx.onResult?.(r, results.length, todo.length);
  }
  return results;
}

/** Share of examples the model got exactly right (negative examples count when it stayed silent). */
export function hitRate(results: readonly TrainingResult[]): number {
  if (results.length === 0) return 0;
  const ok = results.filter((r) => r.outcome === 'exact' || r.outcome === 'negative-ok').length;
  return ok / results.length;
}
