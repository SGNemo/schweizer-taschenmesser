import { aiSchemaOf } from '@/core/ai/scope';
/**
 * Which of the user's training examples the local model sees for one sentence, and how a proposal is
 * compared with an example (the training ground's test run). Pure: no I/O, no model.
 */
import type { ModuleManifest } from '@/core/modules/types';
import { fold } from '../text';
import type { WriteProposal } from '../write/types';
import type { Training, TrainingOp } from './schema';

/** Examples per request: enough to steer, small enough for the 4096-token context. */
export const MAX_PICKED = 4;
/** From this similarity on an example "is" the sentence: the model is asked before the rules. */
export const PREFER_SIMILARITY = 0.75;

const words = (s: string): Set<string> =>
  new Set(
    fold(s)
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 1),
  );

/** Share of words two sentences have in common (Jaccard, 0..1); case and umlauts ignored. */
export function similarity(a: string, b: string): number {
  const x = words(a);
  const y = words(b);
  if (x.size === 0 || y.size === 0) return 0;
  let shared = 0;
  for (const w of x) if (y.has(w)) shared += 1;
  return shared / (x.size + y.size - shared);
}

/** An example may only be shown when every op names a module and action that are writable right now. */
export function fitsModules(example: Training, writable: readonly ModuleManifest[]): boolean {
  return example.ops.every((op) => {
    const m = writable.find((w) => w.id === op.module);
    return Boolean(aiSchemaOf(m)?.actions?.[op.action]);
  });
}

/**
 * The most similar active examples that fit the writable modules, best first. Examples with no word in
 * common are left out: an unrelated example only costs context.
 */
export function pickTraining<T extends Training & { id?: string }>(
  examples: readonly T[],
  text: string,
  writable: readonly ModuleManifest[],
  opts: { max?: number; exclude?: string } = {},
): T[] {
  return examples
    .filter((e) => e.active && e.id !== opts.exclude && fitsModules(e, writable))
    .map((e) => ({ e, score: similarity(e.input, text) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, opts.max ?? MAX_PICKED)
    .map((x) => x.e);
}

/** The model's answer for an example, in the exact JSON shape the grammar allows. */
export function exampleAnswer(example: Training): string {
  const ops = example.ops.map((op) => {
    const out: Record<string, unknown> = { module: op.module, action: op.action };
    if (op.target) out.target = op.target;
    if (op.data && Object.keys(op.data).length > 0) out.data = op.data;
    return out;
  });
  return JSON.stringify({ ops, confidence: ops.length ? 0.95 : 0, question: '' });
}

/** Result of one example in a test run. */
export type TrainingOutcome =
  'exact' | 'partial' | 'wrong' | 'none' | 'negative-ok' | 'false-positive';

function sameValue(want: unknown, got: unknown): boolean {
  if (typeof want === 'string' && typeof got === 'string') return fold(want) === fold(got);
  return JSON.stringify(want) === JSON.stringify(got);
}

function sameOp(want: TrainingOp, got: WriteProposal['ops'][number]): boolean {
  const target = want.target === undefined || sameValue(want.target, got.target?.title ?? '');
  const data = Object.entries(want.data ?? {}).every(([k, v]) => sameValue(v, got.data?.[k]));
  return target && data;
}

/**
 * `exact`: same modules and actions in the same order, every taught field and target matched (more
 * fields are fine) · `partial`: right modules/actions, a value off · `wrong`: other modules, actions or
 * count · `none`: no proposal · for negative examples `negative-ok` / `false-positive`.
 */
export function scoreTraining(
  example: Training,
  proposal: WriteProposal | undefined,
): TrainingOutcome {
  const got = proposal?.ops ?? [];
  if (example.ops.length === 0) return got.length === 0 ? 'negative-ok' : 'false-positive';
  if (got.length === 0) return 'none';
  if (
    got.length !== example.ops.length ||
    got.some((o, i) => o.module !== example.ops[i]!.module || o.action !== example.ops[i]!.action)
  ) {
    return 'wrong';
  }
  return example.ops.every((op, i) => sameOp(op, got[i]!)) ? 'exact' : 'partial';
}
