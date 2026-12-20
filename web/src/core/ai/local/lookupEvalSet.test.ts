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
import {
  perfectCall,
  planInRounds,
  scoreLookup,
  type LookupCase,
  type LookupExpect,
} from './lookupEval';
import { planLookups, type LocalGenerateRequest } from './lookupPlanner';
import { gbnfAccepts } from './gbnfMatch';
import { buildCallGrammar, CALL_MAX_TOKENS, callHints, PICK_MAX_TOKENS } from './prompts/lookup';

type Expect = LookupExpect;
type Case = LookupCase;

const set = JSON.parse(
  readFileSync(join(__dirname, '../../../../tests/ai/lookup-eval-set.json'), 'utf8'),
) as { today: string; cases: Case[] };

/** The call step's answer a perfect model gives for `e`. */
const callAnswer = (e: Expect): string => perfectCall(e, set.today);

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
    for (const c of set.cases)
      expect(scoreLookup(c, plans.get(c.id)!, set.today), c.id).toBe('exact');
  });

  it('scoreLookup tells the outcomes apart', () => {
    const today = set.today;
    const c = set.cases.find((x) => x.expect.tool === 'run_query')!;
    const call = (name: string, input: object) => ({
      kind: 'lookup' as const,
      module: c.expect.module!,
      call: { name, input },
    });
    expect(scoreLookup(c, { kind: 'answer', reason: 'no-model' }, today)).toBe('invalid');
    expect(scoreLookup(c, { kind: 'answer', reason: 'no-lookup' }, today)).toBe('missed');
    expect(scoreLookup(c, call('search', { text: 'x' }), today)).toBe('module');
    expect(scoreLookup(c, { ...call('run_query', {}), module: 'zzz' }, today)).toBe('wrong');
    const none = set.cases.find((x) => x.expect.none)!;
    expect(scoreLookup(none, call('run_query', {}), today)).toBe('wrong');
  });

  it('scoreLookup checks the details a case names', () => {
    const today = set.today;
    const byId = (id: string) => set.cases.find((x) => x.id === id)!;
    const query = (id: string, input: object) => ({
      kind: 'lookup' as const,
      module: byId(id).expect.module!,
      call: { name: 'run_query', input: { collection: byId(id).expect.collection, ...input } },
    });
    const done = { field: 'done', op: 'eq', value: false };
    // An invented filter, a missing one, or no range where one is named: right call, details off.
    expect(scoreLookup(byId('lk-01'), query('lk-01', { filters: [done] }), today)).toBe('details');
    expect(
      scoreLookup(
        byId('lk-15'),
        query('lk-15', { filters: [done, { field: 'title', op: 'contains', value: 'offen' }] }),
        today,
      ),
    ).toBe('details');
    expect(scoreLookup(byId('lk-15'), query('lk-15', {}), today)).toBe('details');
    // The same bounds written another way count: a relative range, explicit days or date filters.
    expect(
      scoreLookup(
        byId('lk-01'),
        query('lk-01', { filters: [done], range: { relative: 'this_week' } }),
        today,
      ),
    ).toBe('exact');
    expect(
      scoreLookup(
        byId('lk-03'),
        query('lk-03', { filters: [{ field: 'startDate', op: 'eq', value: '2026-09-30' }] }),
        today,
      ),
    ).toBe('exact');
    // A word of the question matches a part of it; field alternatives; null range = none at all.
    const dentist = { field: 'title', op: 'contains', value: 'zahnarzttermin' };
    expect(
      scoreLookup(
        byId('lk-04'),
        query('lk-04', {
          filters: [dentist],
          range: { from: today, to: '2026-12-31' },
          sort: { field: 'startDate', dir: 'asc' },
        }),
        today,
      ),
    ).toBe('exact');
    const counted = { filters: [{ ...done, value: true }], aggregate: 'count' };
    expect(scoreLookup(byId('lk-13'), query('lk-13', counted), today)).toBe('exact');
    expect(
      scoreLookup(
        byId('lk-13'),
        query('lk-13', { ...counted, range: { relative: 'today' } }),
        today,
      ),
    ).toBe('details');
    const search = (text: string) => ({
      kind: 'lookup' as const,
      module: 'notes',
      call: { name: 'search', input: { text } },
    });
    expect(scoreLookup(byId('lk-09'), search('Rezept Linsensuppe'), today)).toBe('exact');
    expect(scoreLookup(byId('lk-09'), search('Rezept'), today)).toBe('details');
  });

  it.each(set.cases.filter((c) => !c.expect.none).map((c) => [c.id, c] as const))(
    "%s: the call grammar lets a model write the case's ideal call",
    async (_id, c) => {
      await loadAiSchemas(visibleManifests);
      const e = c.expect;
      const m = aiModules(visibleFrom(visibleManifests, c.visible).query).find(
        (q) => q.id === e.module,
      )!;
      const dateField = e.collection ? m.aiSchema.collections[e.collection]?.dateField : undefined;
      const grammar = buildCallGrammar(m, callHints(c.input));
      expect(gbnfAccepts(grammar, perfectCall(e, set.today, dateField))).toBe(true);
    },
  );
});
