/**
 * Measures local model candidates on the lookup eval set (`tests/ai/lookup-eval-set.json`): the two-step flow of a
 * local chat (pick a module, then one read call), with the app's own prompts and grammars (`planInRounds` replays
 * `planLookups`). The model runs in `llm-batch`, as for the write eval. Skipped unless a binary and models are given:
 * `npm run ai:eval -- --lookups --bin <llm-batch> --models qwen3.5-4b=<file.gguf>` (`docs/howto/ai-actions.md`).
 *
 * Per model: plans exact (details too) / call right / module right / wrong / missed / negatives kept out / invalid
 * answers, latency per step.
 */
import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'vitest';
import { loadAiSchemas } from '@/core/ai/scope';
import { visibleManifests } from '@/core/modules/registry';
import { findModel, TEMPLATES, type TemplateId } from './catalogue';
import { planInRounds, scoreLookup, type LookupCase, type LookupOutcome } from './lookupEval';
import { PICK_MAX_TOKENS } from './prompts/lookup';
import { formatChat } from './prompts/v1';

const bin = process.env.AI_EVAL_BIN;
const models = (process.env.AI_EVAL_MODELS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)
  .map((s) => {
    const i = s.indexOf('=');
    return { id: s.slice(0, i), path: s.slice(i + 1) };
  });
const gpuLayers = process.env.AI_EVAL_GPU_LAYERS ?? '0';
const threads = process.env.AI_EVAL_THREADS;
const context = process.env.AI_EVAL_CONTEXT ?? '4096';
const out = process.env.AI_EVAL_OUT;
const limit = Number(process.env.AI_EVAL_LIMIT ?? 0) || undefined;

const set = JSON.parse(
  readFileSync(join(__dirname, '../../../../tests/ai/lookup-eval-set.json'), 'utf8'),
) as { today: string; cases: LookupCase[] };
const cases = limit ? set.cases.slice(0, limit) : set.cases;

interface Row {
  id: string;
  ok: boolean;
  result?: { text: string; prompt_ms: number; generate_ms: number; stop: string };
}

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length === 0 ? 0 : s[Math.floor(s.length / 2)]!;
};
const pct = (n: number, d: number) => (d === 0 ? '–' : `${((n / d) * 100).toFixed(1)} %`);

describe.skipIf(!bin || models.length === 0)('local models on the lookup eval set', () => {
  for (const model of models) {
    it(`measures ${model.id}`, { timeout: 2 * 60 * 60 * 1000 }, async () => {
      await loadAiSchemas(visibleManifests);
      const entry = findModel(model.id);
      const template = (entry?.template ??
        process.env.AI_EVAL_TEMPLATE ??
        'chatml-nothink') as TemplateId;
      if (!(template in TEMPLATES)) throw new Error(`unknown template ${template}`);
      const dir = mkdtempSync(join(tmpdir(), 'nemo-lookup-eval-'));
      const pickMs: number[] = [];
      const callMs: number[] = [];
      let round = 0;

      const plans = await planInRounds(cases, set.today, (requests) => {
        round += 1;
        const input = join(dir, `round${round}.jsonl`);
        const output = join(dir, `out${round}.jsonl`);
        writeFileSync(
          input,
          requests
            .map((r) =>
              JSON.stringify({
                id: r.id,
                prompt: formatChat(template, r.system, r.user),
                grammar: r.grammar,
                max_tokens: r.maxTokens,
              }),
            )
            .join('\n'),
        );
        const args = ['--model', model.path, '--input', input, '--output', output];
        args.push('--gpu-layers', gpuLayers, '--context', context);
        if (threads) args.push('--threads', threads);
        const run = spawnSync(bin!, args, { stdio: ['ignore', 'inherit', 'inherit'] });
        if (run.status !== 0) throw new Error(`llm-batch failed (${run.status})`);
        const lines = readFileSync(output, 'utf8').trim().split('\n');
        lines.pop(); // the summary line
        const steps = new Map(requests.map((r) => [r.id, r.maxTokens === PICK_MAX_TOKENS]));
        const answers = new Map<string, string>();
        for (const line of lines) {
          const row = JSON.parse(line) as Row;
          if (!row.ok || !row.result || row.result.stop !== 'done') continue;
          answers.set(row.id, row.result.text);
          (steps.get(row.id) ? pickMs : callMs).push(row.result.prompt_ms + row.result.generate_ms);
        }
        return Promise.resolve(answers);
      });

      const outcomes = cases.map((c) => scoreLookup(c, plans.get(c.id)!, set.today));
      const count = (o: LookupOutcome, which: (c: LookupCase) => boolean = () => true) =>
        outcomes.filter((x, i) => x === o && which(cases[i]!)).length;
      const isNone = (c: LookupCase) => c.expect.none === true;
      const positives = cases.filter((c) => !isNone(c)).length;
      const negatives = cases.length - positives;
      const has = (c: LookupCase) => !isNone(c);
      const table = [
        `### ${model.id} – lookups, ${gpuLayers === '0' ? 'CPU' : 'GPU'}, ${cases.length} questions`,
        '',
        '| exact | call right | module right | wrong | missed | negatives kept out | invalid | pick median | call median |',
        '|---|---|---|---|---|---|---|---|---|',
        `| ${pct(count('exact', has), positives)} | ${pct(count('exact', has) + count('details'), positives)} | ${pct(count('exact', has) + count('details') + count('module'), positives)} | ${pct(count('wrong', has), positives)} | ${pct(count('missed'), positives)} | ${count('exact', isNone)}/${negatives} | ${count('invalid')} | ${(median(pickMs) / 1000).toFixed(1)} s | ${(median(callMs) / 1000).toFixed(1)} s |`,
        '',
        ...cases
          .map((c, i) => [c, outcomes[i]] as const)
          .filter(([, o]) => o !== 'exact')
          .map(([c, o]) => `- ${c.id} ${o}: ${JSON.stringify(plans.get(c.id))}`),
        '',
      ].join('\n');
      process.stdout.write(`\n${table}\n`);
      if (out) appendFileSync(out, `${table}\n`);
    });
  }
});
