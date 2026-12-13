/**
 * "Vorschlag holen" in the training ground: what the app would read from a sentence today – the rules
 * first, then the built-in model (with the other examples) – as a starting point the user corrects.
 * Device only: no provider is ever asked here.
 */
import { loadAiSchemas } from '@/core/ai/scope';
import type { TaschenmesserDB } from '@/core/db/db';
import type { ModuleManifest } from '@/core/modules/types';
import { now } from '@/core/time/now';
import { createLocalStage } from '../local/stage';
import { localStageReady } from '../local/state';
import { writableModules } from '../prompt';
import { parseWrite } from '../write/rules/parse';
import type { ProposedOp, Stage } from '../write/types';
import type { TrainingOp } from './schema';

export const toTrainingOps = (ops: readonly ProposedOp[]): TrainingOp[] =>
  ops.map((o) => ({
    module: o.module,
    action: o.action,
    ...(o.target?.title ? { target: o.target.title } : {}),
    ...(o.data && Object.keys(o.data).length > 0 ? { data: { ...o.data } } : {}),
  }));

/** The day `today` at the current time of day (the rules read "um 9" against it). */
function clockOn(today: string): Date {
  const d = new Date(now());
  const [y, m, day] = today.split('-').map(Number);
  d.setFullYear(y!, m! - 1, day!);
  return d;
}

export async function suggestOps(
  text: string,
  ctx: {
    manifests: readonly ModuleManifest[];
    today: string;
    database: TaschenmesserDB;
    exclude?: string;
    signal?: AbortSignal;
  },
): Promise<{ ops: TrainingOp[]; stage: Stage } | undefined> {
  await loadAiSchemas(ctx.manifests);
  const writable = writableModules(ctx.manifests);
  if (writable.length === 0 || !text.trim()) return undefined;
  const byRules = await parseWrite(text, {
    manifests: writable,
    database: ctx.database,
    now: clockOn(ctx.today),
    today: ctx.today,
  }).catch(() => undefined);
  if (byRules && byRules.ops.length > 0) return { ops: toTrainingOps(byRules.ops), stage: 'rule' };
  if (!localStageReady()) return undefined;
  const local = await createLocalStage({ exclude: ctx.exclude }).propose(text, {
    manifests: writable,
    today: ctx.today,
    database: ctx.database,
    signal: ctx.signal,
  });
  return local ? { ops: toTrainingOps(local.ops), stage: 'local' } : undefined;
}
