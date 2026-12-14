/**
 * Evaluation of stage 0 (rules) on `tests/ai/eval-set.json`: ≥ 150 invented German inputs over all
 * modules (create, change, delete, mark, several entries, typos, slang, relative dates, comma
 * amounts) plus negatives (searches and questions). `npm run ai:eval` prints the table; the normal
 * test run only guards the numbers. Later stages (local model) are measured with the same set.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import evalSet from '../../../../tests/ai/eval-set.json';
import heldOut from '../../../../tests/ai/eval-heldout.json';
import blind from '../../../../tests/ai/eval-blind.json';
import { db } from '@/core/db/db';
import { createCollectionRepo } from '@/core/db/repo';
import { visibleManifests } from '@/core/modules/registry';
import { setNow } from '@/core/time/now';
import { clearAll } from '../testing';
import { fold } from '../text';
import { prepareProposal } from './prepare';
import { parseWrite } from './rules/parse';
import type { ProposedOp } from './types';
import { aiSchemaOf } from '../scope';

interface ExpectedOp {
  module: string;
  action: string;
  data?: Record<string, unknown>;
  target?: string;
}
interface Case {
  id: string;
  input: string;
  tags: string[];
  expect: ExpectedOp[];
}

const manifests = visibleManifests.filter((m) => m.id !== 'example');
const NOW = new Date(2026, 8, 29, 10, 0);
const TODAY = evalSet.today;

type Outcome = 'exact' | 'partial' | 'wrong' | 'escalate' | 'negative-ok' | 'false-positive';

const subset = (actual: unknown, expected: unknown): boolean => {
  if (expected === null || typeof expected !== 'object') return actual === expected;
  if (Array.isArray(expected)) return JSON.stringify(actual) === JSON.stringify(expected);
  if (actual === null || typeof actual !== 'object') return false;
  return Object.entries(expected).every(([k, v]) =>
    subset((actual as Record<string, unknown>)[k], v),
  );
};

beforeAll(async () => {
  setNow(() => NOW.getTime());
  await clearAll();
  await db.table('_imports').clear();
  for (const f of evalSet.fixtures) {
    const manifest = manifests.find((m) => m.id === f.module)!;
    await createCollectionRepo(manifest, f.collection, db).create(
      f.data as Record<string, unknown>,
      'id' in f ? { id: f.id as string } : undefined,
    );
  }
});
afterAll(() => setNow());

async function run(c: Case): Promise<{ outcome: Outcome; got?: ProposedOp[] }> {
  const proposal = await parseWrite(c.input, { manifests, database: db, now: NOW, today: TODAY });
  if (c.expect.length === 0) {
    return { outcome: proposal ? 'false-positive' : 'negative-ok', got: proposal?.ops };
  }
  if (!proposal) return { outcome: 'escalate' };
  const got = proposal.ops;
  if (
    got.length !== c.expect.length ||
    got.some((o, i) => o.module !== c.expect[i]!.module || o.action !== c.expect[i]!.action)
  ) {
    return { outcome: 'wrong', got };
  }
  const ctx = { manifests, known: manifests, database: db, today: TODAY };
  const prepared = await prepareProposal(got, ctx).catch(() => undefined);
  if (!prepared) return { outcome: 'partial', got };
  const ok = c.expect.every((e, i) => {
    const p = prepared[i]!;
    const dataOk = subset(got[i]!.data ?? {}, e.data ?? {});
    const targetOk = e.target === undefined || fold(p.targetTitle ?? '') === fold(e.target);
    return dataOk && targetOk;
  });
  return { outcome: ok ? 'exact' : 'partial', got };
}

describe.each([
  ['tuning set', evalSet],
  ['held-out set', heldOut],
  ['blind set', blind],
] as const)('%s', (name, set) => {
  const cases = set.cases as Case[];
  it('has at least 140 invented inputs with negatives', () => {
    expect(cases.length).toBeGreaterThanOrEqual(140);
    expect(cases.filter((c) => c.expect.length === 0).length).toBeGreaterThanOrEqual(20);
    expect(new Set(cases.map((c) => c.id)).size).toBe(cases.length);
    const modules = new Set(cases.flatMap((c) => c.expect.map((e) => e.module)));
    for (const m of manifests.filter((x) => Object.keys(aiSchemaOf(x)?.actions ?? {}).length > 0)) {
      expect(modules.has(m.id), `eval set covers ${m.id}`).toBe(true);
    }
  });

  it('stage 0 handles most inputs correctly and rarely gets one wrong', async () => {
    const results: { c: Case; outcome: Outcome; got?: ProposedOp[] }[] = [];
    for (const c of cases) results.push({ c, ...(await run(c)) });

    const count = (o: Outcome, f: (c: Case) => boolean = () => true) =>
      results.filter((r) => r.outcome === o && f(r.c)).length;
    const positives = results.filter((r) => r.c.expect.length > 0);
    const negatives = results.filter((r) => r.c.expect.length === 0);
    const exact = count('exact');
    const partial = count('partial');
    const wrong = count('wrong');
    const escalate = count('escalate');
    const falsePositives = count('false-positive');
    const pct = (n: number, d: number) => `${((n / d) * 100).toFixed(1)} %`;

    if (process.env.AI_EVAL) {
      const lines = [
        '',
        `Stage 0 (rules, 0 tokens), ${name}, ${cases.length} inputs (${positives.length} entries, ${negatives.length} negatives)`,
        `  exact            ${exact}\t${pct(exact, positives.length)}`,
        `  module right, fields off  ${partial}\t${pct(partial, positives.length)}`,
        `  wrong module/action       ${wrong}\t${pct(wrong, positives.length)}`,
        `  passed on (stage 1/2)     ${escalate}\t${pct(escalate, positives.length)}`,
        `  negatives kept out        ${count('negative-ok')}/${negatives.length}  (false positives: ${falsePositives})`,
        '',
        'By kind:',
      ];
      for (const tag of [
        'create',
        'update',
        'delete',
        'transition',
        'multi',
        'typo',
        'slang',
        'relative-date',
        'hard',
      ]) {
        const sub = positives.filter((r) => r.c.tags.includes(tag));
        if (sub.length === 0) continue;
        const e = sub.filter((r) => r.outcome === 'exact').length;
        lines.push(`  ${tag.padEnd(14)} ${e}/${sub.length} exact`);
      }
      lines.push('', 'Not exact:');
      for (const r of results.filter((x) => !['exact', 'negative-ok'].includes(x.outcome))) {
        lines.push(
          `  [${r.outcome}] ${r.c.id}: ${JSON.stringify(r.c.input)} -> ${JSON.stringify(r.got ?? null)}`,
        );
      }
      process.stdout.write(`${lines.join('\n')}\n`);
    }

    // Guards (CI): the rules must stay useful and, above all, must not act wrongly.
    expect(falsePositives / negatives.length).toBeLessThanOrEqual(0.02);
    expect(wrong / positives.length).toBeLessThanOrEqual(0.01);
    expect(exact / positives.length).toBeGreaterThanOrEqual(0.9);
  });

  it('keeps module and action when the wording is only dressed up (case, politeness, punctuation)', async () => {
    const dress: ((t: string) => string)[] = [
      (t) => t.toLowerCase(),
      (t) => `Bitte ${t}`,
      (t) => `${t} bitte`,
      (t) => `${t}!`,
      (t) => `  ${t.replace(/ /g, '  ')} `,
    ];
    let total = 0;
    let kept = 0;
    let negKept = 0;
    let negTotal = 0;
    for (const c of cases) {
      for (const f of dress) {
        const proposal = await parseWrite(f(c.input), {
          manifests,
          database: db,
          now: NOW,
          today: TODAY,
        });
        if (c.expect.length === 0) {
          negTotal++;
          if (!proposal) negKept++;
          continue;
        }
        total++;
        // A proposal that differs is wrong; passing on to the next stage is allowed.
        const same =
          proposal !== undefined &&
          proposal.ops.length === c.expect.length &&
          proposal.ops.every(
            (o, i) => o.module === c.expect[i]!.module && o.action === c.expect[i]!.action,
          );
        if (same || proposal === undefined) kept++;
      }
    }
    if (process.env.AI_EVAL) {
      process.stdout.write(
        `  dressed up (${name}): ${kept}/${total} not wrong, negatives out ${negKept}/${negTotal}\n`,
      );
    }
    expect(kept / total).toBeGreaterThanOrEqual(0.98);
    expect(negKept / negTotal).toBeGreaterThanOrEqual(0.97);
  });
});
