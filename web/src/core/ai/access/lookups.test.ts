import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getManifest, visibleManifests } from '@/core/modules/registry';
import type { ChatContextSource, ModuleManifest } from '@/core/modules/types';
import { setNow } from '@/core/time/now';
import { taskRepo } from '@/modules/todos/repo';
import { taskSchema } from '@/modules/todos/schema';
import { clearAll, seed, TODAY, useFixedClock } from '@/core/ai/testing';
import { HELP_TOPICS } from './help';
import { capText, LOOKUP_CHARS, runLookup } from './lookups';
import { visibleFrom } from './visible';

beforeEach(async () => {
  useFixedClock();
  await clearAll();
  await seed();
});
afterEach(() => setNow());

const deps = (ids: string[], extra: Partial<Parameters<typeof runLookup>[1]> = {}) => ({
  set: visibleFrom(visibleManifests, ids),
  today: TODAY,
  ...extra,
});

describe('capText', () => {
  it('keeps a short text', () => {
    expect(capText('a\nb', 100)).toEqual({ text: 'a\nb' });
    expect(capText('a\nb', 100, 3)).toEqual({ text: 'a\nb\n+ 3 weitere', more: 3 });
  });

  it('drops whole lines from the end, counts them and stays within the cap', () => {
    const text = ['Kopf', ...Array.from({ length: 50 }, (_, i) => `- Zeile ${i}`)].join('\n');
    const r = capText(text, 120, 2);
    expect(r.text.length).toBeLessThanOrEqual(120);
    expect(r.text).toMatch(/\n\+ \d+ weitere$/);
    expect(r.more).toBe(2 + 50 + 1 - (r.text.split('\n').length - 1));
  });

  it('a single long line is cut', () => {
    expect(capText('x'.repeat(500), 50).text.length).toBeLessThanOrEqual(50);
  });
});

describe('runLookup', () => {
  it('run_query: at most 10 rows, the rest as a count', async () => {
    for (let i = 0; i < 14; i++)
      await taskRepo.create(taskSchema.parse({ listId: 'inbox', title: `Aufgabe ${i}` }));
    const l = await runLookup(
      { name: 'run_query', input: { module: 'todos', collection: 'task', limit: 50 } },
      deps(['todos']),
    );
    expect(l.failed).toBeUndefined();
    expect(l.modules).toEqual(['todos']);
    expect(l.text.split('\n').filter((x) => x.startsWith('- '))).toHaveLength(10);
    expect(l.more).toBe(17 - 10);
    expect(l.text).toMatch(/\+ 7 weitere$/);
  });

  it('run_query: an aggregate is one line', async () => {
    const l = await runLookup(
      {
        name: 'run_query',
        input: { module: 'invoices', collection: 'invoice', aggregate: 'sum:amountMinor' },
      },
      deps(['invoices']),
    );
    expect(l.text.split('\n')).toHaveLength(1);
    expect(l.more).toBeUndefined();
  });

  it('the character cap holds', async () => {
    const l = await runLookup(
      { name: 'run_query', input: { module: 'todos', collection: 'task' } },
      deps(['todos'], { maxChars: 40 }),
    );
    expect(l.text.length).toBeLessThanOrEqual(40);
    expect(LOOKUP_CHARS).toBe(2000);
  });

  it('a module outside the visible set, an unknown tool, a bad input: failed lookups, no throw', async () => {
    const hidden = await runLookup(
      { name: 'run_query', input: { module: 'invoices', collection: 'invoice' } },
      deps(['todos']),
    );
    expect(hidden).toMatchObject({ failed: true, modules: [] });
    expect(hidden.text).not.toMatch(/Stadtwerke|Vodafone/);
    expect(await runLookup({ name: 'delete_all', input: {} }, deps(['todos']))).toMatchObject({
      failed: true,
    });
    expect(
      await runLookup({ name: 'run_query', input: { module: 'todos' } }, deps(['todos'])),
    ).toMatchObject({ failed: true });
    expect(
      await runLookup(
        {
          name: 'run_query',
          input: {
            module: 'todos',
            collection: 'task',
            filters: [{ field: 'nope', op: 'eq', value: 1 }],
          },
        },
        deps(['todos']),
      ),
    ).toMatchObject({ failed: true, text: 'Nachschlagen nicht möglich (unknown-field).' });
    expect(
      await runLookup(
        { name: 'show_agenda', input: { relative: 'today', sources: ['invoices'] } },
        deps(['todos']),
      ),
    ).toMatchObject({ failed: true });
    expect(
      await runLookup(
        { name: 'run_computed', input: { module: 'invoices', name: 'open' } },
        deps(['todos']),
      ),
    ).toMatchObject({ failed: true });
  });

  it('run_computed and show_agenda inside the visible set', async () => {
    const computed = await runLookup(
      { name: 'run_computed', input: { module: 'invoices', name: 'open' } },
      deps(['invoices']),
    );
    expect(computed).toMatchObject({ modules: ['invoices'] });
    expect(computed.failed).toBeUndefined();
    const agenda = await runLookup(
      { name: 'show_agenda', input: { relative: 'next_7_days' } },
      deps(['todos']),
    );
    expect(agenda.text).toContain('Milch kaufen');
    expect(agenda.text).not.toContain('Sonnenschein'); // calendar is not visible
  });

  it('search sees only the visible set', async () => {
    const l = await runLookup({ name: 'search', input: { text: 'Stadtwerke' } }, deps(['todos']));
    expect(l.text).not.toContain('Stadtwerke Musterstadt');
    const hit = await runLookup(
      { name: 'search', input: { text: 'Stadtwerke' } },
      deps(['invoices']),
    );
    expect(hit.text).toContain('Stadtwerke');
  });

  it('describe_module, app_help and open', async () => {
    const d = await runLookup(
      { name: 'describe_module', input: { module: 'todos' } },
      deps(['todos']),
    );
    expect(d.text).toMatch(/^todos: /);
    expect(d.text).not.toContain('actions:');
    const dw = await runLookup(
      { name: 'describe_module', input: { module: 'todos' } },
      deps(['todos'], { writable: ['todos'] }),
    );
    expect(dw.text).toContain('actions:');
    expect(
      (await runLookup({ name: 'describe_module', input: { module: 'invoices' } }, deps(['todos'])))
        .failed,
    ).toBe(true);
    expect((await runLookup({ name: 'app_help', input: { topic: 'sync' } }, deps([]))).text).toBe(
      HELP_TOPICS.sync,
    );
    expect(
      await runLookup({ name: 'open', input: { target: 'todos' } }, deps(['todos'])),
    ).toMatchObject({
      link: '/todos',
      text: 'Link: /todos',
    });
    expect((await runLookup({ name: 'open', input: { target: 'todos' } }, deps([]))).failed).toBe(
      true,
    );
  });
});

describe('module_context switches', () => {
  it('passes only the switches the module knows (a synced or old value switches nothing else on)', async () => {
    const seen: (readonly string[])[] = [];
    const source: ChatContextSource = {
      options: [{ id: 'notes', label: () => 'n', hint: () => 'h' }],
      async build({ options }) {
        seen.push(options);
        return { text: 'Ein Satz.' };
      },
    };
    // A unique id: the source loader caches per id.
    const fake = {
      ...getManifest('planner')!,
      id: 'ctxopts',
      name: 'ctxopts',
      contributions: { chatContext: () => Promise.resolve({ default: source }) },
    } as unknown as ModuleManifest;
    const l = await runLookup(
      { name: 'module_context', input: { module: 'ctxopts' } },
      {
        set: visibleFrom([fake], ['ctxopts']),
        today: TODAY,
        options: { ctxopts: ['notes', 'passwords'] },
      },
    );
    expect(l.failed).toBeFalsy();
    expect(seen).toEqual([['notes']]);
  });
});
