/**
 * Measuring the local two-step lookup flow (`lookupPlanner.ts`) on the lookup eval set (`tests/ai/lookup-eval-set.json`)
 * with a batch runner (`llm-batch`): every case runs the app's own `planLookups`, so the prompts and grammars are
 * exactly what the app sends. The batch runner answers many requests at once, so the plans run in rounds: each round
 * replays every case with the answers known so far and collects the next request it needs (the pick step, then the
 * call step), until no case needs one. Scoring compares the plan with the case's `expect`. Test support only.
 */
import { visibleFrom } from '@/core/ai/access/visible';
import { visibleManifests } from '@/core/modules/registry';
import { planLookups, type LocalGenerateRequest, type LookupPlan } from './lookupPlanner';

export interface LookupExpect {
  module?: string;
  tool?: 'run_query' | 'run_computed' | 'search';
  collection?: string;
  name?: string;
  none?: true;
}
export interface LookupCase {
  id: string;
  input: string;
  visible: string[];
  tags: string[];
  expect: LookupExpect;
}

/** One request of a round: `id` is `<case id>#<step>` (step 0 = the first model call of that case). */
export interface BatchRequest extends LocalGenerateRequest {
  id: string;
}
/** Runs one round of requests; the answer text per request id (absent = no answer). */
export type RunBatch = (requests: readonly BatchRequest[]) => Promise<ReadonlyMap<string, string>>;

/** The plans of all cases, run in rounds of batched model calls (at most two model steps per case). */
export async function planInRounds(
  cases: readonly LookupCase[],
  today: string,
  runBatch: RunBatch,
): Promise<Map<string, LookupPlan>> {
  const answers = new Map<string, string>();
  const asked = new Set<string>();
  for (let round = 0; round < 3; round++) {
    const pending: BatchRequest[] = [];
    for (const c of cases) {
      let step = 0;
      await planLookups({
        question: c.input,
        set: visibleFrom(visibleManifests, c.visible),
        today,
        generate: (req) => {
          const id = `${c.id}#${step++}`;
          if (answers.has(id)) return Promise.resolve(answers.get(id));
          if (!asked.has(id)) pending.push({ ...req, id });
          return Promise.resolve(undefined);
        },
      });
    }
    if (pending.length === 0) break;
    for (const r of pending) asked.add(r.id);
    for (const [id, text] of await runBatch(pending)) answers.set(id, text);
  }
  const plans = new Map<string, LookupPlan>();
  for (const c of cases) {
    let step = 0;
    plans.set(
      c.id,
      await planLookups({
        question: c.input,
        set: visibleFrom(visibleManifests, c.visible),
        today,
        generate: () => Promise.resolve(answers.get(`${c.id}#${step++}`)),
      }),
    );
  }
  return plans;
}

/** How a plan compares with its case. */
export type LookupOutcome =
  /** Right module and right call (or rightly no lookup). */
  | 'exact'
  /** Right module, another call. */
  | 'module'
  /** A lookup in another module, or a lookup where none was wanted. */
  | 'wrong'
  /** No lookup where one was wanted. */
  | 'missed'
  /** The model gave no usable answer (outside the grammar, nothing). */
  | 'invalid';

export function scoreLookup(c: LookupCase, plan: LookupPlan): LookupOutcome {
  const e = c.expect;
  if (plan.kind === 'answer' && plan.reason === 'no-model') return 'invalid';
  if (e.none) return plan.kind === 'lookup' ? 'wrong' : 'exact';
  if (plan.kind !== 'lookup') return 'missed';
  if (plan.module !== e.module) return 'wrong';
  const input = (plan.call.input ?? {}) as Record<string, unknown>;
  const same =
    plan.call.name === e.tool &&
    (e.collection === undefined || input.collection === e.collection) &&
    (e.name === undefined || input.name === e.name);
  return same ? 'exact' : 'module';
}
