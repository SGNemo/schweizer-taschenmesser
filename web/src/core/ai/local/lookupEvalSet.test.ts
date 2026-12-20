/**
 * The lookup eval set (`tests/ai/lookup-eval-set.json`) is answerable: every expected module is visible and has the
 * expected collection or computed view, and a model that answers exactly what a case expects gets that plan from
 * `planLookups` (ids, tools and JSON shapes the parsers take). So a measurement on a real model scores the model,
 * not a broken case.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { visibleFrom } from '@/core/ai/access/visible';
import { aiModules, loadAiSchemas } from '@/core/ai/scope';
import { visibleManifests } from '@/core/modules/registry';
import { planInRounds, scoreLookup, type LookupCase, type LookupExpect } from './lookupEval';
import { planLookups, type LocalGenerateRequest } from './lookupPlanner';
import { CALL_MAX_TOKENS, PICK_MAX_TOKENS } from './prompts/lookup';

type Expect = LookupExpect;
type Case = LookupCase;

const set = JSON.parse(
  readFileSync(join(__dirname, '../../../../tests/ai/lookup-eval-set.json'), 'utf8'),
) as { today: string; cases: Case[] };

/** The call step's answer a perfect model gives for `e`. */
function callAnswer(e: Expect): string {
  if (e.tool === 'run_query')
    return JSON.stringify({ tool: e.tool, input: { collection: e.collection } });
  if (e.tool === 'run_computed') return JSON.stringify({ tool: e.tool, input: { name: e.name } });
  return JSON.stringify({ tool: 'search', input: { text: 'x' } });
}

describe('lookup eval set', () => {
  it('has unique ids, at least 20 cases and negatives', () => {
    expect(PICK_MAX_TOKENS).not.toBe(CALL_MAX_TOKENS);
    const ids = set.cases.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThanOrEqual(20);
    expect(set.cases.filter((c) => c.expect.none).length).toBeGreaterThanOrEqual(4);
  });

  it.each(set.cases.map((c) => [c.id, c] as const))('%s is answerable', async (_id, c) => {
    await loadAiSchemas(visibleManifests);
    const visible = visibleFrom(visibleManifests, c.visible);
    expect(visible.ids).toEqual(expect.arrayContaining(c.visible));
    const e = c.expect;
    if (!e.none) {
      const m = aiModules(visible.query).find((q) => q.id === e.module);
      expect(m, `${e.module} visible with an aiSchema`).toBeDefined();
      if (e.collection) expect(Object.keys(m!.aiSchema.collections)).toContain(e.collection);
      if (e.name) expect(Object.keys(m!.aiSchema.computed ?? {})).toContain(e.name);
    }
    // The pick step is told apart by its own token limit (the call step's is larger).
    const generate = (req: LocalGenerateRequest) =>
      Promise.resolve(
        req.maxTokens === PICK_MAX_TOKENS
          ? JSON.stringify({ module: e.none ? 'none' : e.module })
          : e.none
            ? JSON.stringify({ tool: 'none' })
            : callAnswer(e),
      );
    const plan = await planLookups({ question: c.input, set: visible, today: set.today, generate });
    if (e.none) expect(plan).toEqual({ kind: 'answer', reason: 'no-lookup' });
    else {
      expect(plan).toMatchObject({ kind: 'lookup', module: e.module, call: { name: e.tool } });
      if (plan.kind === 'lookup' && e.collection)
        expect(plan.call.input).toMatchObject({ collection: e.collection });
      if (plan.kind === 'lookup' && e.name) expect(plan.call.input).toMatchObject({ name: e.name });
    }
  });

  it('planInRounds batches the two steps and a perfect model scores every case exact', async () => {
    await loadAiSchemas(visibleManifests);
    const rounds: number[] = [];
    const plans = await planInRounds(set.cases, set.today, (requests) => {
      rounds.push(requests.length);
      const byCase = new Map(set.cases.map((c) => [c.id, c.expect]));
      return Promise.resolve(
        new Map(
          requests.map((r) => {
            const e = byCase.get(r.id.split('#')[0]!)!;
            const text =
              r.maxTokens === PICK_MAX_TOKENS
                ? JSON.stringify({ module: e.none ? 'none' : e.module })
                : e.none
                  ? JSON.stringify({ tool: 'none' })
                  : callAnswer(e);
            return [r.id, text];
          }),
        ),
      );
    });
    // Round 1: every first step; round 2: the call steps after a pick.
    expect(rounds).toHaveLength(2);
    for (const c of set.cases) expect(scoreLookup(c, plans.get(c.id)!), c.id).toBe('exact');
  });

  it('scoreLookup tells the outcomes apart', () => {
    const c = set.cases.find((x) => x.expect.tool === 'run_query')!;
    const call = (name: string, input: object) => ({
      kind: 'lookup' as const,
      module: c.expect.module!,
      call: { name, input },
    });
    expect(scoreLookup(c, { kind: 'answer', reason: 'no-model' })).toBe('invalid');
    expect(scoreLookup(c, { kind: 'answer', reason: 'no-lookup' })).toBe('missed');
    expect(scoreLookup(c, call('search', { text: 'x' }))).toBe('module');
    expect(scoreLookup(c, { ...call('run_query', {}), module: 'zzz' })).toBe('wrong');
    const none = set.cases.find((x) => x.expect.none)!;
    expect(scoreLookup(none, call('run_query', {}))).toBe('wrong');
  });
});
