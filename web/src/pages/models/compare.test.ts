import { describe, expect, it } from 'vitest';
import type { ProviderEntry } from '@/core/ai/config';
import { findModel } from '@/core/ai/local/catalogue';
import {
  builtinKey,
  MAX_COMPARE,
  ollamaKey,
  ownKey,
  runTrial,
  toggleKey,
  type CompareItem,
  type TrialDeps,
  type TrialState,
} from './compare';

const A = findModel('qwen3-4b')!;
const B = findModel('phi-4-mini')!;
const entry = { id: 'ollama', kind: 'ollama' } as ProviderEntry;

const items: CompareItem[] = [
  { kind: 'builtin', key: builtinKey(A.id), model: A, installed: true },
  { kind: 'builtin', key: builtinKey(B.id), model: B, installed: false },
  { kind: 'ollama', key: ollamaKey('llama3'), entry, model: 'llama3' },
];

function deps(over: Partial<TrialDeps> = {}): { d: TrialDeps; calls: string[] } {
  const calls: string[] = [];
  let t = 0;
  return {
    calls,
    d: {
      async builtin(model, _s, _q, _signal, onToken) {
        calls.push(`start ${model.id}`);
        onToken('Ant');
        onToken('wort');
        calls.push(`end ${model.id}`);
        return { text: 'Antwort', generatedTokens: 40, generateMs: 2000 };
      },
      async ollama(_e, model) {
        calls.push(`start ${model}`);
        calls.push(`end ${model}`);
        return { text: ' Ollama sagt ', generatedTokens: 30 };
      },
      clock: () => (t += 1500),
      ...over,
    },
  };
}

function collect() {
  const log: [string, TrialState][] = [];
  const last = new Map<string, TrialState>();
  return {
    log,
    last,
    report: (key: string, s: TrialState) => {
      log.push([key, s]);
      last.set(key, s);
    },
  };
}

describe('own files in the trial', () => {
  it('ask an own file like a built-in model (its template comes along)', async () => {
    const { d, calls } = deps();
    const c = collect();
    const own = {
      id: 'own-x.gguf',
      label: 'X',
      file: 'own-x.gguf',
      template: 'llama3' as const,
      bytes: 1,
    };
    await runTrial(
      [{ kind: 'own', key: ownKey(own.file), model: own }],
      'Frage',
      'system',
      new AbortController().signal,
      c.report,
      d,
    );
    expect(calls).toEqual(['start own-x.gguf', 'end own-x.gguf']);
    expect(c.last.get(ownKey(own.file))).toMatchObject({ state: 'done', text: 'Antwort' });
  });
});

describe('toggleKey', () => {
  it('adds in order, removes, and never goes past the maximum', () => {
    let keys: string[] = [];
    for (const k of ['a', 'b', 'c', 'd']) keys = toggleKey(keys, k, true);
    expect(keys).toEqual(['a', 'b', 'c']);
    expect(keys).toHaveLength(MAX_COMPARE);
    expect(toggleKey(keys, 'b', false)).toEqual(['a', 'c']);
    expect(toggleKey(['a'], 'a', true)).toEqual(['a']);
  });
});

describe('runTrial', () => {
  it('asks one model after another and skips what is not installed', async () => {
    const { d, calls } = deps();
    const c = collect();
    await runTrial(items, 'Frage', 'system', new AbortController().signal, c.report, d);
    expect(calls).toEqual(['start qwen3-4b', 'end qwen3-4b', 'start llama3', 'end llama3']);
    expect(c.last.get(builtinKey(B.id))).toEqual({ state: 'skipped' });
    expect(c.log).toContainEqual([builtinKey(A.id), { state: 'running', text: 'Antwort' }]);
  });

  it('reports time and speed: the model’s own generate time, else the whole wait', async () => {
    const { d } = deps();
    const c = collect();
    await runTrial(items, 'Frage', 'system', new AbortController().signal, c.report, d);
    expect(c.last.get(builtinKey(A.id))).toEqual({
      state: 'done',
      text: 'Antwort',
      ms: 1500,
      tokensPerSecond: 20,
    });
    expect(c.last.get(ollamaKey('llama3'))).toEqual({
      state: 'done',
      text: 'Ollama sagt',
      ms: 1500,
      tokensPerSecond: 20,
    });
  });

  it('a model that cannot load or answer is "failed", the next one still runs', async () => {
    const { d, calls } = deps({ builtin: async () => undefined });
    const c = collect();
    await runTrial(items, 'Frage', 'system', new AbortController().signal, c.report, d);
    expect(c.last.get(builtinKey(A.id))).toEqual({ state: 'failed' });
    expect(calls).toContain('start llama3');
    expect(c.last.get(ollamaKey('llama3'))?.state).toBe('done');
  });

  it('after an abort the rest never start', async () => {
    const stop = new AbortController();
    const { d, calls } = deps({
      builtin: async () => {
        stop.abort();
        throw new Error('cancelled');
      },
    });
    const c = collect();
    await runTrial(items, 'Frage', 'system', stop.signal, c.report, d);
    expect(c.last.get(builtinKey(A.id))).toEqual({ state: 'cancelled' });
    expect(c.last.get(ollamaKey('llama3'))).toEqual({ state: 'cancelled' });
    expect(calls).not.toContain('start llama3');
  });
});
