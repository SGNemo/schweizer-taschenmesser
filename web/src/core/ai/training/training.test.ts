import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setPlatform } from '@/core/platform';
import { createFakeLocalModel, type FakeLocalModel } from '@/core/platform/fakeLocalModel';
import { createWebPlatform } from '@/core/platform/web';
import { setNow } from '@/core/time/now';
import { ask, type AskDeps } from '../assistant';
import { findModel } from '../local/catalogue';
import { writeLocalPrefs } from '../local/prefs';
import { createLocalStage } from '../local/stage';
import { useLocalModel } from '../local/state';
import { writableModules } from '../prompt';
import { clearAll, ctxFor, seed, TODAY, useFixedClock } from '../testing';
import { exampleAnswer, pickTraining, scoreTraining, similarity } from './pick';
import type { Training } from './schema';
import { activeTraining, listTraining, trainingRepo } from './store';

const MODEL = findModel('qwen3.5-4b')!;

const example = (over: Partial<Training> = {}): Training => ({
  input: 'Schreib Katzenfutter auf die Einkaufsliste',
  today: TODAY,
  ops: [{ module: 'calendar', action: 'create', data: { title: 'Katzenfutter' } }],
  active: true,
  source: 'manual',
  ...over,
});

let fake: FakeLocalModel;

beforeEach(async () => {
  useFixedClock();
  await clearAll();
  await seed();
  writeLocalPrefs({ file: MODEL.file, first: true, autoLoad: true, gpu: true });
  fake = createFakeLocalModel({
    models: [{ file: MODEL.file, bytes: MODEL.bytes }],
    answer: () =>
      JSON.stringify({
        ops: [
          {
            module: 'calendar',
            action: 'create',
            data: { title: 'Steuerberaterin', startDate: '2026-10-02', kind: 'reminder' },
          },
        ],
        confidence: 0.9,
        question: '',
      }),
  });
  setPlatform({ ...createWebPlatform(), localModel: fake });
  await useLocalModel.getState().refresh();
});
afterAll(() => {
  setNow();
  setPlatform(undefined);
});

const deps = (): AskDeps => {
  const { manifests, known } = ctxFor();
  return {
    manifests,
    known,
    today: TODAY,
    database: db,
    write: { enabled: true, modulesOff: [], cloud: false, local: createLocalStage() },
  };
};

describe('training store', () => {
  it('keeps rows with the envelope and lists only active ones for the model', async () => {
    await trainingRepo().create(example());
    await trainingRepo().create(example({ input: 'Aus', active: false }));
    expect(await listTraining()).toHaveLength(2);
    expect((await activeTraining()).map((r) => r.input)).toEqual([example().input]);
    const [row] = await db.table('_aiTraining').toArray();
    expect(row).toHaveProperty('_f');
  });

  it('refuses an empty sentence or more than eight ops', async () => {
    await expect(trainingRepo().create(example({ input: '  ' }))).rejects.toThrow();
    const op = example().ops[0]!;
    await expect(
      trainingRepo().create(example({ ops: Array.from({ length: 9 }, () => op) })),
    ).rejects.toThrow();
  });
});

describe('picking examples', () => {
  const writable = () => writableModules(ctxFor().manifests);

  it('ranks by shared words, ignores case and umlauts, drops unrelated and unknown actions', () => {
    expect(similarity('Müll rausbringen', 'mull RAUSBRINGEN')).toBe(1);
    const rows = [
      { ...example({ input: 'Katzenfutter kaufen' }), id: 'a' },
      { ...example({ input: 'Katzenfutter auf die Liste' }), id: 'b' },
      { ...example({ input: 'Ganz anderes Thema' }), id: 'c' },
      {
        ...example({ input: 'Katzenfutter Liste', ops: [{ module: 'nope', action: 'x' }] }),
        id: 'd',
      },
      { ...example({ input: 'Katzenfutter auf die Liste', active: false }), id: 'e' },
    ];
    const picked = pickTraining(rows, 'Katzenfutter auf die Liste setzen', writable());
    expect(picked.map((r) => r.id)).toEqual(['b', 'a']);
    expect(
      pickTraining(rows, 'Katzenfutter auf die Liste', writable(), { exclude: 'b' }).map(
        (r) => r.id,
      ),
    ).toEqual(['a']);
  });

  it('renders the answer in the grammar shape; a negative example has no ops', () => {
    expect(JSON.parse(exampleAnswer(example()))).toEqual({
      ops: [{ module: 'calendar', action: 'create', data: { title: 'Katzenfutter' } }],
      confidence: 0.95,
      question: '',
    });
    expect(JSON.parse(exampleAnswer(example({ ops: [] })))).toEqual({
      ops: [],
      confidence: 0,
      question: '',
    });
  });
});

describe('scoring a test run', () => {
  const op = (data: Record<string, unknown>, target?: string) => ({
    ops: [
      {
        module: 'calendar',
        action: 'create',
        data,
        ...(target ? { target: { title: target } } : {}),
      },
    ],
    stage: 'local' as const,
    confidence: 0.9,
  });

  it('exact, partial, wrong, none and the negative outcomes', () => {
    expect(scoreTraining(example(), op({ title: 'katzenfutter', startDate: '2026-10-01' }))).toBe(
      'exact',
    );
    expect(scoreTraining(example(), op({ title: 'Hundefutter' }))).toBe('partial');
    expect(
      scoreTraining(example(), { ...op({}), ops: [{ module: 'todos', action: 'create' }] }),
    ).toBe('wrong');
    expect(scoreTraining(example(), undefined)).toBe('none');
    expect(scoreTraining(example({ ops: [] }), undefined)).toBe('negative-ok');
    expect(scoreTraining(example({ ops: [] }), op({ title: 'x' }))).toBe('false-positive');
  });
});

describe('stage 1 with training examples', () => {
  it('puts similar examples in the user part, after the cached system part', async () => {
    await trainingRepo().create(
      example({ input: 'Leg was für die Steuerberaterin fest, Montag', today: '2026-09-22' }),
    );
    await ask('Leg bitte etwas für die Steuerberaterin fest, sie meldet sich Freitag', deps());
    const { prompt } = fake.requests[0]!;
    const own = prompt.indexOf('Eigene Beispiele des Nutzers');
    expect(own).toBeGreaterThan(prompt.indexOf('Examples:'));
    expect(prompt).toContain('Heute: 2026-09-22');
    expect(prompt).toContain('Eingabe: Leg was für die Steuerberaterin fest, Montag');
    expect(prompt.lastIndexOf('Eingabe:')).toBeGreaterThan(own);
  });

  it('without examples the prompt is the plain v1 prompt', async () => {
    await ask('Leg bitte etwas für die Steuerberaterin fest, sie meldet sich Freitag', deps());
    expect(fake.requests[0]!.prompt).not.toContain('Eigene Beispiele');
  });

  it('a taught sentence goes to the model before the rules', async () => {
    const sentence = 'Rechnung Stadtwerke 89,90 € fällig 15.10.';
    await ask(sentence, deps());
    expect(fake.requests).toHaveLength(0); // the rules understand it
    await trainingRepo().create(example({ input: sentence }));
    const res = await ask(sentence, deps());
    expect(fake.requests).toHaveLength(1);
    expect(res).toMatchObject({ ok: true, result: { kind: 'write', stage: 'local' } });
  });
});
