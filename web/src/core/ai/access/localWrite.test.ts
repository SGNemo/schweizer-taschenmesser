import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clearAll, seed, TODAY, useFixedClock } from '@/core/ai/testing';
import { writableModules } from '@/core/ai/prompt';
import { aiModules, loadAiSchemas } from '@/core/ai/scope';
import { visibleManifests } from '@/core/modules/registry';
import { setNow } from '@/core/time/now';
import { readsLikeCommand, ruleOps } from './localWrite';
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
