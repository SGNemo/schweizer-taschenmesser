import { beforeAll, describe, expect, it } from 'vitest';
import { visibleFrom } from '@/core/ai/access/visible';
import { aiModules, loadAiSchemas } from '@/core/ai/scope';
import { TODAY } from '@/core/ai/testing';
import { visibleManifests } from '@/core/modules/registry';
import {
  LOCAL_LOOKUP_ROWS,
  planLookups,
  type LocalGenerate,
  type LocalGenerateRequest,
} from './lookupPlanner';
import { gbnfAccepts } from './gbnfMatch';
import { buildCallGrammar, buildPickGrammar, questionWords } from './prompts/lookup';

beforeAll(async () => {
  await loadAiSchemas(visibleManifests);
});

/** A scripted model: answer n for request n. */
function model(answers: (string | undefined)[]) {
  const requests: LocalGenerateRequest[] = [];
  const generate: LocalGenerate = (req) => {
    requests.push(req);
    return Promise.resolve(answers[requests.length - 1]);
  };
  return { requests, generate };
}

const plan = (ids: string[], answers: (string | undefined)[], question = 'Was ist offen?') => {
  const m = model(answers);
  return {
    m,
    result: planLookups({
      question,
      set: visibleFrom(visibleManifests, ids),
      today: TODAY,
      generate: m.generate,
    }),
  };
};

/** Every rule a grammar names is defined, and every line is a rule (what llama.cpp would reject). */
function expectWellFormed(grammar: string) {
  const defined = new Set<string>();
  const lines = grammar.split('\n');
  for (const line of lines) {
    expect(line, line).toMatch(/^[a-z0-9-]+ ::= /);
    defined.add(line.split(' ::= ')[0]!);
  }
  for (const line of lines) {
    const body = line
      .split(' ::= ')[1]!
      .replace(/"(?:[^"\\]|\\.)*"/g, ' ')
      .replace(/\[(?:[^\]\\]|\\.)*\]/g, ' ')
      .replace(/\{\d+(,\d+)?\}/g, ' ');
    // Repetitions stay bounded, so an answer always ends.
    expect(body, line).not.toMatch(/[*+]/);
    for (const name of body.match(/[a-z][a-z0-9-]*/g) ?? []) {
      expect(defined.has(name), `${name} in ${line}`).toBe(true);
    }
  }
  expect(defined.has('root')).toBe(true);
}

describe('planLookups', () => {
  it('nothing visible: answers without a model call', async () => {
    const { m, result } = plan([], ['{"module":"todos"}']);
    expect(await result).toEqual({ kind: 'answer', reason: 'nothing-visible' });
    expect(m.requests).toHaveLength(0);
  });

  it('one visible module skips the pick and asks for one call with that schema only', async () => {
    const { m, result } = plan(
      ['todos'],
      ['{"tool":"run_query","input":{"collection":"task","aggregate":"count"}}'],
    );
    expect(await result).toEqual({
      kind: 'lookup',
      module: 'todos',
      call: {
        name: 'run_query',
        input: { collection: 'task', aggregate: 'count', module: 'todos' },
      },
    });
    expect(m.requests).toHaveLength(1);
    expect(m.requests[0]!.system).toContain('module "todos"');
    expect(m.requests[0]!.system).toContain('task[Aufgabe]');
    expect(m.requests[0]!.system).not.toContain('calendar');
    expect(m.requests[0]!.user).toContain('Frage: Was ist offen?');
  });

  it('two steps: pick from the visible index, then the call of the picked module', async () => {
    const { m, result } = plan(
      ['todos', 'calendar', 'accounts'],
      ['{"module":"calendar"}', '{"tool":"search","input":{"text":"Zahnarzt"}}'],
    );
    expect(await result).toMatchObject({
      kind: 'lookup',
      module: 'calendar',
      call: { name: 'search', input: { text: 'Zahnarzt' } },
    });
    const [pick, call] = m.requests;
    expect(pick!.grammar).toContain('"\\"todos\\""');
    expect(pick!.grammar).toContain('"\\"calendar\\""');
    expect(pick!.grammar).toContain('"\\"none\\""');
    // The vault never reaches a prompt or a grammar, even when its id is passed.
    for (const r of m.requests) {
      expect(r.system + r.grammar).not.toContain('accounts');
      expect(r.system + r.grammar).not.toContain('vault');
    }
    expect(call!.system).toContain('module "calendar"');
    expect(call!.system).not.toContain('task[Aufgabe]');
  });

  it('a chatContext-only module is read whole: no second model call', async () => {
    const { m, result } = plan(['todos', 'planner'], ['{"module":"planner"}']);
    expect(await result).toEqual({
      kind: 'lookup',
      module: 'planner',
      call: { name: 'module_context', input: { module: 'planner' } },
    });
    expect(m.requests).toHaveLength(1);
  });

  it('one chatContext-only module still asks the pick, so "Hallo" reads nothing', async () => {
    const { m, result } = plan(['weather'], ['{"module":"none"}'], 'Hallo');
    expect(await result).toEqual({ kind: 'answer', reason: 'no-lookup' });
    expect(m.requests[0]!.grammar).toContain('"\\"weather\\""');
    const read = plan(['weather'], ['{"module":"weather"}'], 'Regnet es morgen?');
    expect(await read.result).toMatchObject({ kind: 'lookup', call: { name: 'module_context' } });
  });

  it('"none" answers without data', async () => {
    expect(await plan(['todos', 'calendar'], ['{"module":"none"}']).result).toEqual({
      kind: 'answer',
      reason: 'no-lookup',
    });
    expect(await plan(['todos'], ['{"tool":"none"}']).result).toEqual({
      kind: 'answer',
      reason: 'no-lookup',
    });
  });

  it('no model, an answer outside the list or broken JSON: answers without data', async () => {
    for (const answers of [
      [undefined],
      ['{"module":"mail"}'],
      ['{"module":"todos"}', 'kaputt'],
      ['{"module":"todos"}', '{"tool":"delete_all"}'],
    ]) {
      expect(await plan(['todos', 'calendar'], answers).result).toEqual({
        kind: 'answer',
        reason: 'no-model',
      });
    }
  });

  it('an aborted question asks nothing more', async () => {
    const ctrl = new AbortController();
    const requests: LocalGenerateRequest[] = [];
    const out = await planLookups({
      question: 'Was ist offen?',
      set: visibleFrom(visibleManifests, ['todos', 'calendar']),
      today: TODAY,
      signal: ctrl.signal,
      generate: (req) => {
        requests.push(req);
        ctrl.abort();
        return Promise.resolve('{"module":"todos"}');
      },
    });
    expect(out).toEqual({ kind: 'answer', reason: 'no-model' });
    expect(requests).toHaveLength(1);
  });

  it('the one local lookup takes 5 rows', () => {
    expect(LOCAL_LOOKUP_ROWS).toBe(5);
  });
});

describe('lookup grammars', () => {
  it('pick: only the given ids and none', () => {
    const g = buildPickGrammar(['todos', 'calendar']);
    expectWellFormed(g);
    expect(g).toBe(
      'root ::= "{" "\\"module\\":" ("\\"todos\\"" | "\\"calendar\\"" | "\\"none\\"") "}"',
    );
  });

  it('call: well formed and bounded for every module with an aiSchema', () => {
    for (const m of aiModules(visibleManifests)) {
      const g = buildCallGrammar(m, questionWords('Wann ist der nächste Zahnarzttermin?'));
      expectWellFormed(g);
      for (const c of Object.keys(m.aiSchema.collections)) {
        expect(g).toContain(`\\"collection\\":\\"${c}\\"`);
      }
      for (const n of Object.keys(m.aiSchema.computed ?? {})) {
        expect(g).toContain(`"\\"${n}\\""`);
      }
    }
  });

  it('call: fields, sums and ranges come from the collection', () => {
    const finance = aiModules(visibleManifests).find((m) => m.id === 'finance')!;
    const g = buildCallGrammar(finance, []);
    const money = Object.entries(finance.aiSchema.collections)
      .flatMap(([, c]) => Object.entries(c.fields))
      .find(([, t]) => t === 'money')!;
    expect(g).toContain(`"\\"sum:${money[0]}\\""`);
    expect(g).toContain('"\\"this_month\\""');
  });

  const mod = (id: string) => aiModules(visibleManifests).find((m) => m.id === id)!;
  const call = (input: object) => JSON.stringify({ tool: 'run_query', input });

  it('questionWords: letters and digits, 3 or more, each once', () => {
    expect(questionWords('Was ist am 3. Mai 2026 offen? Was ist offen!')).toEqual([
      'Was',
      'ist',
      'Mai',
      '2026',
      'offen',
    ]);
    expect(questionWords('?!')).toEqual([]);
    expect(questionWords('na\u0308chste')).toEqual(['nächste']);
  });

  it('call: a text filter or search holds only words of the question (or their start)', () => {
    const g = buildCallGrammar(
      mod('calendar'),
      questionWords('Wann ist der nächste Zahnarzttermin?'),
    );
    const title = (value: string) =>
      call({ collection: 'event', filters: [{ field: 'title', op: 'contains', value }] });
    expect(gbnfAccepts(g, title('Zahnarzttermin'))).toBe(true);
    // "nächste": from today on, no end day needed.
    expect(
      gbnfAccepts(
        g,
        call({
          collection: 'event',
          filters: [{ field: 'title', op: 'contains', value: 'Zahnarzt' }],
          range: { from: '2026-09-29' },
          sort: { field: 'startDate', dir: 'asc' },
        }),
      ),
    ).toBe(true);
    expect(gbnfAccepts(g, title('Zahnarzt'))).toBe(true);
    expect(gbnfAccepts(g, title('Zah'))).toBe(false);
    expect(gbnfAccepts(g, title('Wartung'))).toBe(false);
    const search = (text: string) => JSON.stringify({ tool: 'search', input: { text } });
    expect(gbnfAccepts(g, search('nächste Zahnarzttermin'))).toBe(true);
    expect(gbnfAccepts(g, search('Arzt'))).toBe(false);
  });

  it('call: values fit their field type; no text filter and no search without words', () => {
    const g = buildCallGrammar(mod('todos'), questionWords('Was ist diese Woche noch offen?'));
    const done = (op: string, value: unknown) =>
      call({ collection: 'task', filters: [{ field: 'done', op, value }] });
    expect(gbnfAccepts(g, done('eq', false))).toBe(true);
    expect(gbnfAccepts(g, done('eq', 'nein'))).toBe(false);
    expect(gbnfAccepts(g, done('lt', false))).toBe(false);
    expect(
      gbnfAccepts(
        g,
        call({
          collection: 'task',
          filters: [{ field: 'done', op: 'eq', value: false }],
          range: { relative: 'this_week' },
          sort: { field: 'dueDate', dir: 'asc' },
        }),
      ),
    ).toBe(true);
    // A date takes a day, never `between` with one value (first measurement); recurrence is no filter.
    const due = (op: string, value: unknown) =>
      call({ collection: 'task', filters: [{ field: 'dueDate', op, value }] });
    expect(gbnfAccepts(g, due('lt', '2026-09-29'))).toBe(true);
    expect(gbnfAccepts(g, due('between', '2026-09-29'))).toBe(false);
    expect(
      gbnfAccepts(
        g,
        call({ collection: 'task', filters: [{ field: 'recurrence', op: 'eq', value: 1 }] }),
      ),
    ).toBe(false);

    const enums = buildCallGrammar(mod('finance'), []);
    const kind = (value: string) =>
      call({ collection: 'transaction', filters: [{ field: 'kind', op: 'eq', value }] });
    expect(gbnfAccepts(enums, kind('expense'))).toBe(true);
    expect(gbnfAccepts(enums, kind('Ausgabe'))).toBe(false);
    expect(
      gbnfAccepts(
        enums,
        call({
          collection: 'transaction',
          filters: [{ field: 'payee', op: 'contains', value: 'x' }],
        }),
      ),
    ).toBe(false);
    expect(enums).not.toContain('"search"');
  });

  it('the planner gives the call step the words of the question', async () => {
    const { m, result } = plan(
      ['calendar'],
      [
        call({
          collection: 'event',
          filters: [{ field: 'title', op: 'contains', value: 'Zahnarzt' }],
        }),
      ],
      'Wann ist der nächste Zahnarzttermin?',
    );
    expect(await result).toMatchObject({ kind: 'lookup', module: 'calendar' });
    expect(m.requests[0]!.grammar).toContain('"Zahn"');
    expect(m.requests[0]!.system).not.toContain('Zahnarzt');
  });
});
