/**
 * Measuring the local two-step lookup flow (`lookupPlanner.ts`) on the lookup eval set (`tests/ai/lookup-eval-set.json`)
 * with a batch runner (`llm-batch`): every case runs the app's own `planLookups`, so the prompts and grammars are
 * exactly what the app sends. The batch runner answers many requests at once, so the plans run in rounds: each round
 * replays every case with the answers known so far and collects the next request it needs (the pick step, then the
 * call step), until no case needs one. Scoring compares the plan with the case's `expect`: module and call first, then
 * the details a case names (filters, date bounds, sort, aggregate, search words), so an invented filter or a missing
 * date range is not counted as a hit. Test support only.
 */
import { visibleFrom } from '@/core/ai/access/visible';
import { resolveRange } from '@/core/ai/query/range';
import type { RelativeRange } from '@/core/ai/query/schema';
import { fold } from '@/core/ai/text';
import { visibleManifests } from '@/core/modules/registry';
import { planLookups, type LocalGenerateRequest, type LookupPlan } from './lookupPlanner';

/** One expected filter: `field` may name alternatives (`payee|note`); a text value is matched folded, as a word. */
export interface ExpectFilter {
  field: string;
  op?: string;
  value?: string | number | boolean;
}
/** Date bounds of a call: a relative range, explicit days (an absent side is not checked), or `null` = none at all. */
export type ExpectRange = RelativeRange | { from?: string; to?: string } | null;

export interface LookupExpect {
  module?: string;
  tool?: 'run_query' | 'run_computed' | 'search';
  collection?: string;
  name?: string;
  none?: true;
  /** The call's filters on non-date fields, exactly these (none more); absent = not checked. */
  filters?: ExpectFilter[];
  /** The call's date bounds (its `range` and filters with a date value); absent = not checked. */
  range?: ExpectRange;
  sort?: 'asc' | 'desc';
  /** The aggregate; `null` = none (the question asks for the entries). */
  aggregate?: string | null;
  /** A word the search text must hold (a part of it of at least 4 letters counts). */
  text?: string;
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
  /** Right module and call (tool and collection or view), but a detail the case names is off. */
  | 'details'
  /** Right module, another call. */
  | 'module'
  /** A lookup in another module, or a lookup where none was wanted. */
  | 'wrong'
  /** No lookup where one was wanted. */
  | 'missed'
  /** The model gave no usable answer (outside the grammar, nothing). */
  | 'invalid';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (v: unknown): v is string => typeof v === 'string' && DATE.test(v);
const MIN_WORD = 4;

/** Folded words match when one holds the other and the shorter has at least 4 letters (`Zahnarzt` ~ `Zahnarzttermin`). */
function sameWord(a: string, b: string): boolean {
  const [x, y] = [fold(a).trim(), fold(b).trim()];
  const short = x.length <= y.length ? x : y;
  return short.length >= MIN_WORD && (x.includes(y) || y.includes(x));
}

interface RawFilter {
  field?: unknown;
  op?: unknown;
  value?: unknown;
}

function filterMatches(e: ExpectFilter, f: RawFilter): boolean {
  if (typeof f.field !== 'string' || !e.field.split('|').includes(f.field)) return false;
  // `ne true` says the same as `eq false` for a bool.
  if (e.op === 'eq' && f.op === 'ne' && typeof e.value === 'boolean' && f.value === !e.value)
    return true;
  if (e.op !== undefined && f.op !== e.op) return false;
  if (e.value === undefined) return true;
  return typeof e.value === 'string' && typeof f.value === 'string'
    ? sameWord(e.value, f.value)
    : f.value === e.value;
}

/** The call's date bounds: its range resolved for `today`, narrowed by filters that carry a date. */
function callBounds(input: Record<string, unknown>, today: string): { from?: string; to?: string } {
  const r = input.range as { from?: string; to?: string; relative?: RelativeRange } | undefined;
  let { from, to } = r ? resolveRange(r, today) : { from: undefined, to: undefined };
  for (const f of (input.filters ?? []) as RawFilter[]) {
    if (!isDate(f.value)) continue;
    if (f.op === 'gte' || f.op === 'eq') from = f.value;
    if (f.op === 'lte' || f.op === 'eq') to = f.value;
    if (f.op === 'gt') from = shift(f.value, 1);
    if (f.op === 'lt') to = shift(f.value, -1);
  }
  return { from, to };
}

function shift(day: string, days: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function expectedBounds(range: ExpectRange, today: string): { from?: string; to?: string } | null {
  if (range === null) return null;
  return typeof range === 'string' ? resolveRange({ relative: range }, today) : range;
}

/** The details a case names, checked on a call that has the right tool and collection or view. */
function detailsMatch(e: LookupExpect, input: Record<string, unknown>, today: string): boolean {
  if (e.filters) {
    const plain = ((input.filters ?? []) as RawFilter[]).filter((f) => !isDate(f.value));
    if (plain.length !== e.filters.length) return false;
    const left = [...plain];
    for (const want of e.filters) {
      const i = left.findIndex((f) => filterMatches(want, f));
      if (i < 0) return false;
      left.splice(i, 1);
    }
  }
  if (e.range !== undefined) {
    const got = callBounds(input, today);
    const want = expectedBounds(e.range, today);
    if (want === null) {
      if (got.from !== undefined || got.to !== undefined) return false;
    } else if (
      (want.from !== undefined && got.from !== want.from) ||
      (want.to !== undefined && got.to !== want.to)
    ) {
      return false;
    }
  }
  if (e.sort && (input.sort as { dir?: unknown } | undefined)?.dir !== e.sort) return false;
  if (e.aggregate !== undefined && (input.aggregate ?? null) !== e.aggregate) return false;
  if (
    e.text &&
    !(typeof input.text === 'string' && input.text.split(/\s+/).some((w) => sameWord(w, e.text!)))
  )
    return false;
  return true;
}

export function scoreLookup(c: LookupCase, plan: LookupPlan, today: string): LookupOutcome {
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
  if (!same) return 'module';
  return detailsMatch(e, input, today) ? 'exact' : 'details';
}

/** The call step's answer a perfect model gives for a case (the first alternative of each field). */
export function perfectCall(e: LookupExpect, today: string, sortField = 'x'): string {
  if (e.tool === 'run_computed') return JSON.stringify({ tool: e.tool, input: { name: e.name } });
  if (e.tool === 'search')
    return JSON.stringify({ tool: 'search', input: { text: e.text ?? 'x' } });
  const input: Record<string, unknown> = { collection: e.collection };
  if (e.filters?.length) {
    input.filters = e.filters.map((f) => ({
      field: f.field.split('|')[0],
      op: f.op ?? 'eq',
      value: f.value ?? true,
    }));
  }
  const bounds = e.range === undefined ? null : expectedBounds(e.range, today);
  if (bounds && (bounds.from || bounds.to)) {
    input.range = typeof e.range === 'string' ? { relative: e.range } : bounds;
  }
  if (e.sort) input.sort = { field: sortField, dir: e.sort };
  if (e.aggregate) input.aggregate = e.aggregate;
  return JSON.stringify({ tool: e.tool, input });
}
