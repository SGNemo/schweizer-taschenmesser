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
import {
  buildCallGrammar,
  buildPickGrammar,
  callCollections,
  callHints,
  questionWords,
  tidyFilters,
} from './prompts/lookup';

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
      const hints = callHints('Wie viele Zahnarzttermine hab ich nächste Woche?');
      const g = buildCallGrammar(m, hints);
      expectWellFormed(g);
      for (const c of callCollections(m, hints)) {
        expect(g).toContain(`\\"collection\\":\\"${c}\\"`);
      }
      for (const n of Object.keys(m.aiSchema.computed ?? {})) {
        expect(g).toContain(`"\\"${n}\\""`);
      }
    }
  });

  it('call: fields, sums and ranges come from the collection', () => {
    const finance = aiModules(visibleManifests).find((m) => m.id === 'finance')!;
    const g = buildCallGrammar(finance, callHints('Wie viel diesen Monat?'));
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
    const g = buildCallGrammar(mod('calendar'), callHints('Wann ist der nächste Zahnarzttermin?'));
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
    expect(gbnfAccepts(g, search('Zahnarzttermin'))).toBe(true);
    expect(gbnfAccepts(g, search('Arzt'))).toBe(false);
    // Time and question words never name what to look for.
    expect(gbnfAccepts(g, search('nächste'))).toBe(false);
    expect(gbnfAccepts(g, title('Wann'))).toBe(false);
  });

  it('call: values fit their field type; no text filter and no search without words', () => {
    const g = buildCallGrammar(mod('todos'), callHints('Was ist diese Woche noch offen?'));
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
    // The date field goes through `range` only, never a filter as well (second measurement); recurrence is no filter.
    const due = (op: string, value: unknown) =>
      call({ collection: 'task', filters: [{ field: 'dueDate', op, value }] });
    expect(gbnfAccepts(g, due('lt', '2026-09-29'))).toBe(false);
    expect(gbnfAccepts(g, due('between', '2026-09-29'))).toBe(false);
    // "offen" and "diese" are no text values: no word left, so no search.
    expect(g).not.toContain('"search"');
    expect(
      gbnfAccepts(
        g,
        call({ collection: 'task', filters: [{ field: 'recurrence', op: 'eq', value: 1 }] }),
      ),
    ).toBe(false);

    const enums = buildCallGrammar(mod('finance'), callHints('Was hab ich ausgegeben?'));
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

  it('call: a side collection only when named, aggregate only to count or sum, range only with a time', () => {
    const todos = mod('todos');
    expect(callCollections(todos, callHints('Was ist offen?'))).toEqual(['task']);
    expect(callCollections(todos, callHints('Welche Listen hab ich?'))).toEqual(['task', 'list']);
    const open = buildCallGrammar(todos, callHints('Was ist offen?'));
    expect(gbnfAccepts(open, call({ collection: 'list' }))).toBe(false);
    expect(gbnfAccepts(open, call({ collection: 'task', aggregate: 'count' }))).toBe(false);
    expect(gbnfAccepts(open, call({ collection: 'task', range: { relative: 'today' } }))).toBe(
      false,
    );
    const counted = buildCallGrammar(todos, callHints('Wie viele Aufgaben hab ich erledigt?'));
    expect(gbnfAccepts(counted, call({ collection: 'task', aggregate: 'count' }))).toBe(true);
    // "Aufgaben" names the collection, not a title to look for.
    expect(
      gbnfAccepts(
        counted,
        call({
          collection: 'task',
          filters: [{ field: 'title', op: 'contains', value: 'Aufgaben' }],
        }),
      ),
    ).toBe(false);
    const dated = buildCallGrammar(todos, callHints('Was ist am 3.10. fällig?'));
    expect(
      gbnfAccepts(
        dated,
        call({ collection: 'task', range: { from: '2026-10-03', to: '2026-10-03' } }),
      ),
    ).toBe(true);
    expect(callHints('Was hab ich im August ausgegeben?')).toMatchObject({
      timed: true,
      aggregate: false,
      words: [],
    });
    // Plurals and compounds name a side collection; a word that only starts with a label stays a search word.
    expect(callCollections(mod('finance'), callHints('Welche Konten habe ich?'))).toContain(
      'account',
    );
    expect(callCollections(todos, callHints('Wo ist die Einkaufsliste?'))).toContain('list');
    expect(callHints('Wo ist der Kontoauszug?').words).toEqual(['Kontoauszug']);
    expect(
      gbnfAccepts(
        buildCallGrammar(mod('finance'), callHints('Wo ist der Kontoauszug?')),
        JSON.stringify({ tool: 'search', input: { text: 'Kontoauszug' } }),
      ),
    ).toBe(true);
    // "bis Freitag": an end day alone; "am 3.10" without the last dot is a time too.
    const until = buildCallGrammar(todos, callHints('Was muss ich bis Freitag erledigen?'));
    expect(gbnfAccepts(until, call({ collection: 'task', range: { to: '2026-10-02' } }))).toBe(
      true,
    );
    expect(callHints('Was muss ich bis Freitag erledigen?').words).toEqual([]);
    expect(callHints('Was ist am 3.10').timed).toBe(true);
    expect(callHints('Wie oft war ich im Training?').aggregate).toBe(true);
    expect(callHints('Wie viel kostet Netflix?')).toMatchObject({
      aggregate: true,
      words: ['Netflix'],
    });
  });

  it('call: bool, enum and number filters only when the question says them; a named thing is looked for', () => {
    const cal = buildCallGrammar(mod('calendar'), callHints('Hab ich morgen Termine?'));
    const tomorrow = { relative: 'tomorrow' };
    expect(gbnfAccepts(cal, call({ collection: 'event', range: tomorrow }))).toBe(true);
    expect(
      gbnfAccepts(
        cal,
        call({
          collection: 'event',
          filters: [{ field: 'kind', op: 'eq', value: 'event' }],
          range: tomorrow,
        }),
      ),
    ).toBe(false);
    const reminders = buildCallGrammar(
      mod('calendar'),
      callHints('Welche Erinnerungen hab ich morgen?'),
    );
    expect(
      gbnfAccepts(
        reminders,
        call({
          collection: 'event',
          filters: [{ field: 'kind', op: 'eq', value: 'reminder' }],
          range: tomorrow,
        }),
      ),
    ).toBe(true);

    const todos = mod('todos');
    const overdue = buildCallGrammar(todos, callHints('Welche Aufgaben sind überfällig?'));
    const task = (filters: object[]) =>
      call({ collection: 'task', filters, range: { relative: 'overdue' } });
    expect(gbnfAccepts(overdue, task([{ field: 'done', op: 'eq', value: false }]))).toBe(true);
    expect(gbnfAccepts(overdue, task([{ field: 'priority', op: 'eq', value: 0 }]))).toBe(false);
    expect(gbnfAccepts(overdue, task([{ field: 'someday', op: 'eq', value: false }]))).toBe(false);
    const prio = buildCallGrammar(todos, callHints('Welche Aufgaben haben Priorität 3?'));
    expect(
      gbnfAccepts(
        prio,
        call({ collection: 'task', filters: [{ field: 'priority', op: 'eq', value: 3 }] }),
      ),
    ).toBe(true);
    expect(
      gbnfAccepts(
        buildCallGrammar(todos, callHints('Welche Aufgaben haben eine Fälligkeit?')),
        call({ collection: 'task' }),
      ),
    ).toBe(true);
    // A lowercase leftover word ("machen") never forces a text filter; a cue inside a name does not strip it.
    expect(
      gbnfAccepts(
        buildCallGrammar(todos, callHints('Was muss ich heute machen?')),
        call({ collection: 'task', range: { relative: 'today' } }),
      ),
    ).toBe(true);
    expect(callHints('Was habe ich für Nebenkosten bezahlt?').names).toEqual(['Nebenkosten']);
    expect(
      gbnfAccepts(
        buildCallGrammar(mod('finance'), callHints('Was habe ich für Nebenkosten bezahlt?')),
        JSON.stringify({ tool: 'search', input: { text: 'Nebenkosten' } }),
      ),
    ).toBe(true);

    // "ausgegeben" says expense, never income; "Lebensmittel" has to be looked for (text filter first) or searched.
    const fin = buildCallGrammar(
      mod('finance'),
      callHints('Wie viel hab ich im August für Lebensmittel ausgegeben?'),
    );
    const august = { from: '2026-08-01', to: '2026-08-31' };
    const tx = (filters: object[]) =>
      call({ collection: 'transaction', filters, range: august, aggregate: 'sum:amountMinor' });
    const food = { field: 'payee', op: 'contains', value: 'Lebensmittel' };
    expect(gbnfAccepts(fin, tx([food, { field: 'kind', op: 'eq', value: 'expense' }]))).toBe(true);
    expect(gbnfAccepts(fin, tx([food, { field: 'kind', op: 'eq', value: 'income' }]))).toBe(false);
    expect(gbnfAccepts(fin, tx([{ field: 'kind', op: 'eq', value: 'expense' }]))).toBe(false);
    expect(
      gbnfAccepts(
        fin,
        call({ collection: 'transaction', range: august, aggregate: 'sum:amountMinor' }),
      ),
    ).toBe(false);
    expect(
      gbnfAccepts(fin, JSON.stringify({ tool: 'search', input: { text: 'Lebensmittel' } })),
    ).toBe(true);
  });

  it('tidyFilters: repeated filters once, bool ne as eq, a clashing field dropped', () => {
    const done = (value: boolean, op = 'eq') => ({ field: 'done', op, value });
    // lk-01 of the fourth measurement: the same meaning three times.
    expect(tidyFilters([done(true, 'ne'), done(false), done(false)])).toEqual([done(false)]);
    // lk-02: false, true, false = nothing could match; the field goes, the rest stays.
    const title = { field: 'title', op: 'contains', value: 'Steuer' };
    expect(tidyFilters([done(false), done(true), title, done(false)])).toEqual([title]);
    expect(tidyFilters([title])).toEqual([title]);
  });

  it('the planner passes tidied filters on', async () => {
    const { result } = plan(
      ['todos'],
      [
        call({
          collection: 'task',
          filters: [
            { field: 'done', op: 'eq', value: false },
            { field: 'done', op: 'eq', value: true },
          ],
          range: { relative: 'overdue' },
        }),
      ],
      'Welche Aufgaben sind überfällig?',
    );
    const out = await result;
    expect(out).toMatchObject({ kind: 'lookup', call: { name: 'run_query' } });
    if (out.kind === 'lookup') expect(out.call.input).not.toHaveProperty('filters');
  });

  it('collection defaults name real fields with fitting values', () => {
    for (const m of aiModules(visibleManifests)) {
      for (const [name, c] of Object.entries(m.aiSchema.collections)) {
        for (const [field, value] of Object.entries(c.defaults ?? {})) {
          const type = c.fields[field];
          expect(type, `${m.id}.${name}.${field}`).toBeDefined();
          if (type!.startsWith('enum:')) expect(type!.slice(5).split('|')).toContain(value);
        }
      }
    }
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
