import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { visibleManifests } from '@/core/modules/registry';
import { setNow } from '@/core/time/now';
import type { CompletionRequest, CompletionResult } from '@/core/ai/providers/types';
import { clearAll, seed, TODAY, useFixedClock } from '@/core/ai/testing';
import { intentFromToolCall } from '@/core/ai/prompt';
import {
  askWithAccess,
  DATA_HEADER,
  DECLINED,
  MAX_ROUNDS,
  validateWrite,
  type AccessInput,
} from './loop';
import type { Lookup } from './lookups';
import { visibleFrom } from './visible';

beforeEach(async () => {
  useFixedClock();
  await clearAll();
  await seed();
});
afterEach(() => setNow());

type Answer = Partial<CompletionResult>;

/** A scripted engine: answer n for request n, then plain text. */
function engine(answers: Answer[]) {
  const requests: CompletionRequest[] = [];
  const complete = (req: CompletionRequest): Promise<CompletionResult> => {
    requests.push(structuredClone({ ...req, signal: undefined }));
    const a = answers[requests.length - 1] ?? { text: 'Fertig.' };
    return Promise.resolve({
      toolCalls: [],
      text: '',
      usage: { inputTokens: 10, outputTokens: 5 },
      model: 'fake',
      ...a,
    });
  };
  return { requests, complete };
}

const tasks = { name: 'run_query', input: { module: 'todos', collection: 'task' } };

function input(
  ids: string[],
  e: ReturnType<typeof engine>,
  extra: Partial<AccessInput> = {},
): AccessInput {
  return {
    question: 'Was ist offen?',
    set: visibleFrom(visibleManifests, ids),
    today: TODAY,
    complete: e.complete,
    approve: () => Promise.resolve(true),
    budget: 8000,
    ...extra,
  };
}

describe('askWithAccess', () => {
  it('an answer without tool calls ends after one request', async () => {
    const e = engine([{ text: 'Hallo.' }]);
    const out = await askWithAccess(input(['todos'], e, { system: 'Base prompt.' }));
    expect(out).toMatchObject({ text: 'Hallo.', rounds: [] });
    expect(out.results).toHaveLength(1);
    expect(e.requests[0]!.system).toMatch(/^Base prompt\.\n\nApp access:/);
    expect(e.requests[0]!.system).toContain('todos: ');
    expect(e.requests[0]!.user).toContain('Frage: Was ist offen?');
  });

  it('one round: calls as an assistant turn, results as a quoted block after approval', async () => {
    const e = engine([{ toolCalls: [tasks] }, { text: 'Milch kaufen ist offen.' }]);
    const seen: Lookup[][] = [];
    const out = await askWithAccess(
      input(['todos'], e, {
        approve: (r) => {
          seen.push([...r]);
          return Promise.resolve(true);
        },
        request: { pin: { providerId: 'p1' } },
      }),
    );
    expect(out.text).toBe('Milch kaufen ist offen.');
    expect(out.rounds).toHaveLength(1);
    expect(seen).toEqual(out.rounds);
    const second = e.requests[1]!;
    expect(second.history).toEqual([
      { role: 'user', content: e.requests[0]!.user },
      { role: 'assistant', content: expect.stringMatching(/^Nachschlagen: run_query /) },
    ]);
    expect(second.user.startsWith(DATA_HEADER)).toBe(true);
    expect(second.user).toContain('Milch kaufen');
    expect(second.pin).toEqual({ providerId: 'p1' });
    expect(second.tools.length).toBeGreaterThan(0);
    expect(out.capped).toBeUndefined();
  });

  it(`at most ${MAX_ROUNDS} rounds: the last request offers no tools`, async () => {
    const e = engine([{ toolCalls: [tasks] }, { toolCalls: [tasks] }, { toolCalls: [tasks] }]);
    const out = await askWithAccess(input(['todos'], e));
    expect(out.rounds).toHaveLength(MAX_ROUNDS);
    expect(e.requests).toHaveLength(MAX_ROUNDS + 1);
    expect(e.requests[MAX_ROUNDS]!.tools).toEqual([]);
    expect(e.requests[MAX_ROUNDS]!.user).toMatch(/answer now/);
    expect(out.capped).toBe('rounds');
  });

  it('tool calls in the final answer are dropped and flagged', async () => {
    const e = engine([{ toolCalls: [tasks] }, { toolCalls: [tasks] }, { toolCalls: [tasks] }]);
    const out = await askWithAccess(input(['todos'], e));
    expect(out.droppedCalls).toBe(true);
    expect(out.rounds).toHaveLength(MAX_ROUNDS);
    expect(out.text).toBe('');
    const plain = await askWithAccess(input(['todos'], engine([{ text: 'Hallo.' }])));
    expect(plain.droppedCalls).toBeUndefined();
  });

  it('the character budget ends the lookups', async () => {
    const e = engine([{ toolCalls: [tasks, tasks] }]);
    const out = await askWithAccess(input(['todos'], e, { budget: 30 }));
    expect(out.capped).toBe('chars');
    expect(out.rounds[0]![0]!.text.length).toBeLessThanOrEqual(30);
    expect(out.rounds[0]![1]).toMatchObject({ failed: true });
    expect(e.requests[1]!.tools).toEqual([]);
  });

  it('a failed lookup does not end the question', async () => {
    const e = engine([
      { toolCalls: [{ name: 'run_query', input: { module: 'invoices', collection: 'invoice' } }] },
      { text: 'Dazu habe ich keinen Zugriff.' },
    ]);
    const out = await askWithAccess(input(['todos'], e));
    expect(out.rounds[0]![0]).toMatchObject({ failed: true });
    expect(out.text).toBe('Dazu habe ich keinen Zugriff.');
    expect(e.requests[1]!.user).toContain('Nachschlagen nicht möglich');
  });

  it('a declined round sends only "declined" and no more tools', async () => {
    const e = engine([{ toolCalls: [tasks] }, { text: 'Ohne Daten.' }]);
    const out = await askWithAccess(input(['todos'], e, { approve: () => Promise.resolve(false) }));
    expect(out.declined).toBe(true);
    expect(e.requests[1]!.user).toBe(DECLINED);
    expect(e.requests[1]!.tools).toEqual([]);
  });

  it('propose_actions ends the loop as a validated write intent, nothing is written', async () => {
    const call = {
      name: 'propose_actions',
      input: { ops: [{ module: 'todos', action: 'create', data: { title: 'Brot' } }] },
    };
    const e = engine([{ toolCalls: [call], text: 'Vorschlag:' }]);
    const out = await askWithAccess(input(['todos'], e, { write: true }));
    expect(out.proposal).toMatchObject({
      type: 'write',
      ops: [{ module: 'todos', action: 'create' }],
    });
    expect(out.text).toBe('Vorschlag:');
    expect(e.requests).toHaveLength(1);
    expect(e.requests[0]!.tools.map((t) => t.name)).toContain('propose_actions');
  });

  it('a write proposal outside the writable modules or with too many ops is invalid', async () => {
    const op = { module: 'invoices', action: 'create', data: {} };
    const outside = await askWithAccess(
      input(
        ['todos'],
        engine([{ toolCalls: [{ name: 'propose_actions', input: { ops: [op] } }] }]),
        {
          write: true,
        },
      ),
    );
    expect(outside).toMatchObject({ invalidProposal: true });
    expect(outside.proposal).toBeUndefined();
    const off = await askWithAccess(
      input(
        ['todos'],
        engine([
          {
            toolCalls: [{ name: 'propose_actions', input: { ops: [{ ...op, module: 'todos' }] } }],
          },
        ]),
        { write: true, writeOff: ['todos'] },
      ),
    );
    expect(off.proposal).toBeUndefined();
    // The shared write schema allows 8 ops: 8 pass, 9 are rejected by `writeSchema` itself.
    const ops = (n: number) =>
      Array.from({ length: n }, () => ({
        module: 'todos',
        action: 'create',
        data: { title: 'Brot' },
      }));
    expect(() => intentFromToolCall({ name: 'propose_actions', input: { ops: ops(9) } })).toThrow();
    expect(
      validateWrite({ name: 'propose_actions', input: { ops: ops(8) } }, ['todos']),
    ).toBeDefined();
    const many = ops(9);
    const tooMany = await askWithAccess(
      input(
        ['todos'],
        engine([{ toolCalls: [{ name: 'propose_actions', input: { ops: many } }] }]),
        {
          write: true,
        },
      ),
    );
    expect(tooMany).toMatchObject({ invalidProposal: true });
  });

  it('local: the plan’s one lookup (5 rows) goes quoted into the one answer request, no tools', async () => {
    const e = engine([{ text: 'Zwei Aufgaben sind offen.' }]);
    const seen: Lookup[][] = [];
    const out = await askWithAccess(
      input(['todos'], e, {
        local: true,
        system: 'Base prompt.',
        approve: (r) => {
          seen.push([...r]);
          return Promise.resolve(true);
        },
        localGenerate: () =>
          Promise.resolve(
            '{"tool":"run_query","input":{"collection":"task","sort":{"field":"dueDate","dir":"asc"}}}',
          ),
      }),
    );
    expect(out.text).toBe('Zwei Aufgaben sind offen.');
    expect(out.plan).toMatchObject({ kind: 'lookup', module: 'todos' });
    expect(out.rounds).toHaveLength(1);
    expect(seen).toHaveLength(1);
    expect(e.requests).toHaveLength(1);
    const req = e.requests[0]!;
    expect(req.tools).toEqual([]);
    expect(req.system).toMatch(/^Base prompt\.\n\nApp access:/);
    expect(req.user).toContain('Frage: Was ist offen?');
    expect(req.user).toContain(DATA_HEADER);
    expect(req.user).toContain('Milch kaufen');
  });

  it('local: nothing to look up or no model answers without data and without tools', async () => {
    for (const answer of ['{"tool":"none"}', undefined]) {
      const e = engine([{ text: 'Hallo.' }]);
      const out = await askWithAccess(
        input(['todos'], e, { local: true, localGenerate: () => Promise.resolve(answer) }),
      );
      expect(out).toMatchObject({ text: 'Hallo.', rounds: [], plan: { kind: 'answer' } });
      expect(e.requests[0]!.tools).toEqual([]);
      expect(e.requests[0]!.user).not.toContain(DATA_HEADER);
      expect(e.requests[0]!.system).toContain('no entries were looked up');
    }
    const none = engine([{ text: 'Kein Modul.' }]);
    const out = await askWithAccess(input([], none, { local: true }));
    expect(out.plan).toEqual({ kind: 'answer', reason: 'nothing-visible' });
    expect(none.requests[0]!.system).toContain('no module of the app is visible');
  });

  it('local with writing: a sentence the rules read is the proposal, no plan step and no request', async () => {
    const e = engine([{ text: 'nie' }]);
    let planned = false;
    const out = await askWithAccess(
      input(['todos'], e, {
        question: 'Aufgabe Zahnarzt anrufen',
        local: true,
        write: true,
        localGenerate: () => {
          planned = true;
          return Promise.resolve('{"tool":"none"}');
        },
      }),
    );
    expect(out.proposal).toMatchObject({
      type: 'write',
      ops: [{ module: 'todos', action: 'create' }],
    });
    expect(out.text).toBe('');
    expect(out.proposalBy).toBe('rules');
    expect(planned).toBe(false);
    expect(e.requests).toHaveLength(0);

    // Without writing, or with todos switched off for it, the same sentence goes the lookup way.
    for (const extra of [{ write: false }, { write: true, writeOff: ['todos'] }]) {
      const f = engine([{ text: 'Antwort.' }]);
      const plain = await askWithAccess(
        input(['todos'], f, {
          question: 'Aufgabe Zahnarzt anrufen',
          local: true,
          localGenerate: () => Promise.resolve('{"tool":"none"}'),
          ...extra,
        }),
      );
      expect(plain.proposal).toBeUndefined();
      expect(f.requests).toHaveLength(1);
    }
  });

  it('local with writing: an instruction the rules miss goes once to the model’s write step, then the card', async () => {
    const e = engine([{ text: 'nie' }]);
    const asked: string[] = [];
    const out = await askWithAccess(
      input(['todos'], e, {
        question: 'Notiere Reifenwechsel',
        local: true,
        write: true,
        localGenerate: (req) => {
          asked.push(req.grammar);
          return Promise.resolve(
            JSON.stringify({
              ops: [{ module: 'todos', action: 'create', data: { title: 'Reifenwechsel' } }],
              confidence: 0.8,
              question: '',
            }),
          );
        },
      }),
    );
    expect(out).toMatchObject({
      text: '',
      proposalBy: 'model',
      proposal: { type: 'write', ops: [{ module: 'todos', action: 'create' }] },
    });
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain('confidence');
    expect(e.requests).toHaveLength(0);

    // The model gives nothing the card can write: the sentence goes the lookup way (plan, then the answer).
    const f = engine([{ text: 'Antwort.' }]);
    const steps: string[] = [];
    const plain = await askWithAccess(
      input(['todos'], f, {
        question: 'Notiere Reifenwechsel',
        local: true,
        write: true,
        localGenerate: (req) => {
          steps.push(req.grammar.includes('confidence') ? 'write' : 'plan');
          return Promise.resolve(steps.length === 1 ? 'kaputt' : '{"tool":"none"}');
        },
      }),
    );
    expect(plain.proposal).toBeUndefined();
    expect(steps).toEqual(['write', 'plan']);
    expect(f.requests).toHaveLength(1);
  });

  it('local: a declined lookup is not sent', async () => {
    const e = engine([{ text: 'ok' }]);
    const out = await askWithAccess(
      input(['todos'], e, {
        local: true,
        approve: () => Promise.resolve(false),
        localGenerate: () => Promise.resolve('{"tool":"run_query","input":{"collection":"task"}}'),
      }),
    );
    expect(out.declined).toBe(true);
    expect(e.requests[0]!.user).not.toContain('Milch kaufen');
    expect(e.requests[0]!.system).toContain('chose not to share');
  });
});
