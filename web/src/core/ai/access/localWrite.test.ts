import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clearAll, seed, TODAY, useFixedClock } from '@/core/ai/testing';
import { writableModules } from '@/core/ai/prompt';
import { aiModules, loadAiSchemas } from '@/core/ai/scope';
import { visibleManifests } from '@/core/modules/registry';
import { setNow } from '@/core/time/now';
import { gbnfAccepts } from '@/core/ai/local/gbnfMatch';
import type { LocalGenerateRequest } from '@/core/ai/local/lookupPlanner';
import type { Training } from '@/core/ai/training/schema';
import { LOCAL_ACCEPT } from '@/core/ai/write/stages';
import { modelOps, readsLikeCommand, ruleOps } from './localWrite';
import { visibleFrom } from './visible';

const ALL = ['todos', 'calendar', 'finance', 'notes', 'subscriptions', 'invoices', 'lists'];

beforeEach(async () => {
  useFixedClock();
  await clearAll();
  await seed();
  await loadAiSchemas(visibleManifests);
});
afterEach(() => setNow());

const opsFor = (question: string, ids = ALL) => {
  const set = visibleFrom(visibleManifests, ids);
  return ruleOps(question, aiModules(writableModules(set.query, [])), { today: TODAY, set });
};

describe('ruleOps (writing from a local chat by the rules)', () => {
  it('a plain instruction in a visible writable module becomes ops', async () => {
    expect(await opsFor('Aufgabe Zahnarzt anrufen')).toMatchObject([
      { module: 'todos', action: 'create', data: { title: 'Zahnarzt anrufen' } },
    ]);
  });

  it('questions and chatter never become a write', async () => {
    for (const q of [
      'Hab ich Milch auf der Einkaufsliste?',
      'Muss ich morgen zum Zahnarzt?',
      'Kannst du mir sagen, ob ich morgen einen Termin habe?',
      'Erzähl mir einen Witz über Aufgaben',
      'Ich habe gestern 30 Euro getankt, ist das viel?',
      'Lösche ich besser den Termin morgen?',
      'Soll ich die Rechnung Stadtwerke heute bezahlen?',
      'Sag mir, welche Aufgabe wichtig ist',
    ])
      expect(await opsFor(q), q).toBeUndefined();
  });

  it('no question of the lookup eval set becomes a write', async () => {
    const set = JSON.parse(
      readFileSync(join(__dirname, '../../../../tests/ai/lookup-eval-set.json'), 'utf8'),
    ) as { cases: { input: string; visible: string[] }[] };
    for (const c of set.cases) expect(await opsFor(c.input, c.visible), c.input).toBeUndefined();
  });

  it('only what the card could write as it is: no title, no target found, a hidden module', async () => {
    expect(await opsFor('Erinner mich um 15 Uhr')).toBeUndefined();
    expect(await opsFor('Lösche die Aufgabe Gibtsnichtxyz')).toBeUndefined();
    expect(await opsFor('Aufgabe Zahnarzt anrufen', ['calendar'])).toBeUndefined();
  });

  it('questions without a question mark and chatter do not either', async () => {
    for (const q of [
      'Wofür habe ich 12 € ausgegeben',
      'Erinnerst du dich an die Aufgabe Milch kaufen',
      'Ich will wissen welche Termine morgen sind',
      'Wäre ein Termin morgen 10 Uhr gut',
      'Danke für den Termin morgen 10 Uhr',
      'Ich überlege, einen Termin morgen 10 Uhr zu machen',
      'Vielleicht Termin Zahnarzt morgen 10 Uhr',
      'Schau mal nach Termin Zahnarzt morgen',
      'Kontrollier die Ausgabe 12 € Kaffee',
      'Fragen zur Ausgabe 12 € Kaffee',
      'Gestern 30 Euro getankt, viel',
      'Frage: Termin morgen',
      'Lösche ich besser den Termin morgen',
      'Termin morgen ist doch frei',
      'Aufgabe von gestern war schwer',
      'Notiz dazu brauche ich nicht',
      'Erinnerung an früher ist schön',
      'Plan für morgen steht',
      'Termin morgen 10 Uhr passt mir nicht',
      'Ausgabe 12 € Kaffee war zu teuer',
      'Notiz an mich selbst: ich bin müde',
      'Erinnere dich an gestern',
      'Setz dich morgen 10 Uhr hin',
      'Stell dir vor, Termin morgen 10 Uhr',
      'Notiere dir das nicht',
    ])
      expect(await opsFor(q), q).toBeUndefined();
  });

  it('instructions in their usual forms still become ops', async () => {
    for (const q of [
      'Termin Zahnarzt morgen 10 Uhr',
      'Ausgabe 12 € Kaffee',
      'Lösche die Aufgabe Milch kaufen',
      'Aufgabe herausfinden ob Versicherung zahlt',
      'Erinnere mich morgen um 9 an Zahnarzt',
    ])
      expect(await opsFor(q), q).toBeDefined();
  });

  it('readsLikeCommand', async () => {
    const set = visibleFrom(visibleManifests, ['todos']);
    const writable = aiModules(writableModules(set.query, []));
    expect(readsLikeCommand('Aufgabe Obst kaufen', writable)).toBe(true);
    expect(readsLikeCommand('Leg Brot kaufen an', writable)).toBe(true);
    expect(readsLikeCommand('Aufgabe Obst kaufen?', writable)).toBe(false);
    expect(readsLikeCommand('Termin morgen 10 Uhr', writable)).toBe(false);
    expect(readsLikeCommand('Was ist offen', writable)).toBe(false);
  });
});

/** The model's write answer in the grammar's shape. */
const answer = (ops: unknown[], confidence = 0.8, question = '') =>
  JSON.stringify({ ops, confidence, question });

/** `modelOps` with a scripted model; every request is kept. */
async function modelFor(
  question: string,
  reply: string | undefined,
  opts: { ids?: string[]; training?: (Training & { id?: string })[] } = {},
) {
  const set = visibleFrom(visibleManifests, opts.ids ?? NO_NOTES);
  const requests: LocalGenerateRequest[] = [];
  const ops = await modelOps(question, aiModules(writableModules(set.query, [])), {
    today: TODAY,
    set,
    training: () => Promise.resolve(opts.training ?? []),
    generate: (req) => {
      requests.push(req);
      return Promise.resolve(reply);
    },
  });
  return { ops, requests };
}

/** Visible modules where „Notiere …“ is no rule (with notes visible the rules take it as a note). */
const NO_NOTES = ['todos', 'calendar', 'finance', 'lists'];

const REIFEN = [{ module: 'todos', action: 'create', data: { title: 'Reifenwechsel' } }];

describe('modelOps (stage 1: the local model writes from a chat)', () => {
  it('an instruction the rules miss becomes the model’s ops, asked once with the write grammar', async () => {
    expect(await opsFor('Notiere Reifenwechsel', NO_NOTES)).toBeUndefined();
    const reply = answer(REIFEN);
    const { ops, requests } = await modelFor('Notiere Reifenwechsel', reply);
    expect(ops).toEqual(REIFEN);
    expect(requests).toHaveLength(1);
    const req = requests[0]!;
    expect(gbnfAccepts(req.grammar, reply)).toBe(true);
    expect(req.user).toContain('Notiere Reifenwechsel');
    // The system prompt is the modules' schema: no word of the sentence, no entry.
    expect(req.system).not.toContain('Reifenwechsel');
    expect(req.system).toContain('todos');
  });

  it('questions and chatter never reach the model', async () => {
    for (const q of [
      'Hab ich Milch auf der Einkaufsliste?',
      'Muss ich morgen zum Zahnarzt?',
      'Lösche ich besser den Termin morgen?',
      'Erzähl mir einen Witz über Aufgaben',
      'Termin morgen ist doch frei',
    ]) {
      const { ops, requests } = await modelFor(q, answer(REIFEN));
      expect(ops, q).toBeUndefined();
      expect(requests, q).toHaveLength(0);
    }
  });

  it('no question of the lookup eval set reaches the model', async () => {
    const set = JSON.parse(
      readFileSync(join(__dirname, '../../../../tests/ai/lookup-eval-set.json'), 'utf8'),
    ) as { cases: { input: string; visible: string[] }[] };
    for (const c of set.cases) {
      const { requests } = await modelFor(c.input, answer(REIFEN), { ids: c.visible });
      expect(requests, c.input).toHaveLength(0);
    }
  });

  it('only a proposal the card can write as it is', async () => {
    const q = 'Notiere Reifenwechsel';
    for (const [why, reply] of [
      ['no answer', undefined],
      ['not JSON', 'Reifenwechsel'],
      ['no op', answer([])],
      ['below LOCAL_ACCEPT', answer(REIFEN, LOCAL_ACCEPT - 0.1)],
      ['an open question', answer(REIFEN, 0.9, 'Bis wann?')],
      ['no title', answer([{ module: 'todos', action: 'create', data: {} }])],
      [
        'target not found',
        answer([{ module: 'todos', action: 'delete', target: 'Gibtsnichtxyz' }]),
      ],
    ] as const)
      expect((await modelFor(q, reply)).ops, why).toBeUndefined();
  });

  it('a create word of a hidden module keeps the sentence from the model', async () => {
    const { requests } = await modelFor('Leg eine Aufgabe Reifenwechsel an', answer(REIFEN), {
      ids: ['calendar'],
    });
    expect(requests).toHaveLength(0);
    // An inflected form counts too („Termine“ with the calendar hidden).
    const plural = await modelFor('Trag zwei Termine für Montag ein', answer(REIFEN), {
      ids: ['todos'],
    });
    expect(plural.requests).toHaveLength(0);
    // With tasks visible the same sentence reaches the model.
    const shown = await modelFor('Leg eine Aufgabe Reifenwechsel an', undefined, {
      ids: ['calendar', 'todos'],
    });
    expect(shown.requests).toHaveLength(1);
  });

  it('nothing writable: no request', async () => {
    const set = visibleFrom(visibleManifests, ['todos']);
    let asked = false;
    const ops = await modelOps('Notiere Reifenwechsel', [], {
      today: TODAY,
      set,
      training: () => Promise.resolve([]),
      generate: () => {
        asked = true;
        return Promise.resolve(answer(REIFEN));
      },
    });
    expect(ops).toBeUndefined();
    expect(asked).toBe(false);
  });

  it('the person’s similar taught examples go along in the user turn', async () => {
    // Stored rows carry an id (`pickTraining` leaves out the excluded one).
    const taught: Training & { id: string } = {
      id: 't1',
      input: 'Notiere Ölwechsel',
      today: TODAY,
      ops: [{ module: 'todos', action: 'create', data: { title: 'Ölwechsel' } }],
      active: true,
      source: 'manual',
    };
    const { requests } = await modelFor('Notiere Reifenwechsel', answer(REIFEN), {
      training: [taught],
    });
    expect(requests[0]!.user).toContain('Notiere Ölwechsel');
    expect(requests[0]!.system).not.toContain('Ölwechsel');
  });
});
