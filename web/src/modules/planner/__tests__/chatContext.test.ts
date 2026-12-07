/**
 * The planner as chat context: the text the chat sends (pure), its budget, the round trip through the „Plan einfügen“
 * reader and the proposal detector. Docs: docs/decisions/plan-contract.md (2026-12-07).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setNow } from '@/core/time/now';
import {
  CHAT_HORIZON,
  PLAN_INSTRUCTIONS,
  planContextInput,
  planContextText,
  type PlanContextInput,
} from '../chatContext';
import source from '../chatContext';
import { tPlanner } from '@/strings.planner';
import { withoutMarks } from '../components/ChatPasteDialog';
import { readPastedPlan } from '../pastePlan';

const TODAY = '2026-12-07'; // a Monday
const addDay = (n: number) => `2026-12-${String(7 + n).padStart(2, '0')}`;

const BLOCKER = 'Zahnarzt Dr. Fuchsbauer';
const GOAL = 'Wohnung frei bekommen';

function input(): PlanContextInput {
  return {
    today: TODAY,
    days: [
      {
        date: TODAY,
        free: 240,
        off: false,
        taken: [{ min: 60, label: BLOCKER }],
        goal: GOAL,
        things: [
          { title: 'Steuerordner sortieren', minutes: 45 },
          { title: 'Miete überweisen', minutes: 10, locked: true },
        ],
      },
      {
        date: addDay(1),
        free: 300,
        off: false,
        taken: [],
        things: [{ title: 'Bad putzen', minutes: 30, due: addDay(3) }],
      },
      { date: addDay(2), free: 0, off: true, taken: [], things: [] },
    ],
    week: [{ title: 'Pfand wegbringen', minutes: 15, guess: true }],
    open: [{ title: 'Keller aufräumen', minutes: 60 }],
    later: [{ title: 'Fenster putzen' }],
  };
}

/** Many later things and many empty days: the budget must bite. */
function big(): PlanContextInput {
  const base = input();
  return {
    ...base,
    days: [
      ...base.days,
      ...Array.from({ length: CHAT_HORIZON - 3 }, (_, i) => ({
        date: addDay(3 + i),
        free: 200,
        off: false,
        taken: [],
        things: [{ title: `Aufgabe Nummer ${i} mit längerem Titel`, minutes: 20 }],
      })),
    ],
    open: Array.from({ length: 30 }, (_, i) => ({ title: `Offenes Ding ${i}`, minutes: 25 })),
    later: Array.from({ length: 60 }, (_, i) => ({ title: `Später Ding Nummer ${i}` })),
  };
}

beforeEach(() => setNow(() => new Date(`${TODAY}T10:00:00`).getTime()));
afterEach(() => setNow());

describe('planContextText', () => {
  it('holds open things, day headings, free minutes; a locked thing is marked „fest“', () => {
    const { text, dropped } = planContextText(input(), [], 8000);
    expect(dropped).toBeUndefined();
    expect(text).toContain('Montag 7.12.:');
    expect(text).toContain('Dienstag 8.12.:');
    expect(text).toContain('frei: 240 Min.');
    expect(text).toContain('freier Tag');
    expect(text).toContain('- Steuerordner sortieren (45 Min)');
    expect(text).toContain('- Miete überweisen (10 Min) · fest');
    expect(text).toContain('· fällig 10.12.');
    expect(text).toContain(`${tPlanner.chatText.open}:`);
    // „Noch offen“ sits before the first day heading, so its things keep no day.
    expect(text.indexOf(`${tPlanner.chatText.open}:`)).toBeLessThan(text.indexOf('Montag 7.12.:'));
    expect(text).toContain('- Keller aufräumen');
    expect(text).toContain('Nächste Wochen:');
    expect(text).toContain('- Fenster putzen');
    // The unlocked thing carries no mark.
    expect(text).not.toMatch(/Steuerordner sortieren[^\n]*fest/);
  });

  it('blocker labels and the day goal stay out with the options off and go with them on', () => {
    const off = planContextText(input(), [], 8000).text;
    expect(off).not.toContain(BLOCKER);
    expect(off).not.toContain(GOAL);
    expect(off).toContain('belegt:'); // how much time is taken still goes
    const blockersOnly = planContextText(input(), ['blockers'], 8000).text;
    expect(blockersOnly).toContain(BLOCKER);
    expect(blockersOnly).not.toContain(GOAL);
    const notesOnly = planContextText(input(), ['notes'], 8000).text;
    expect(notesOnly).toContain(GOAL);
    expect(notesOnly).not.toContain(BLOCKER);
    const both = planContextText(input(), ['blockers', 'notes'], 8000).text;
    expect(both).toContain(BLOCKER);
    expect(both).toContain(GOAL);
  });

  it('a small budget cuts from the far end, names what is left out and keeps to the budget', () => {
    const full = planContextText(big(), [], 100_000);
    expect(full.dropped).toBeUndefined();
    const budget = Math.floor(full.text.length / 3);
    const cut = planContextText(big(), [], budget);
    expect(cut.text.length).toBeLessThanOrEqual(budget);
    expect(cut.dropped).toBeTruthy();
    // Today is the last to go; the far end goes first.
    expect(cut.text).toContain('Montag 7.12.:');
    expect(cut.text).not.toContain('Später Ding Nummer 59');
    expect(cut.text).not.toContain(`Aufgabe Nummer ${CHAT_HORIZON - 4}`);
    expect(cut.dropped).toMatch(/Nächste Wochen/);
  });

  it('a budget below even today still returns a text within it', () => {
    for (const budget of [40, 120, 300]) {
      const { text } = planContextText(big(), [], budget);
      expect(text.length, String(budget)).toBeLessThanOrEqual(budget);
    }
  });

  it('round trip: the plan reader finds the things on the same days, the meta lines are prose', () => {
    const { text } = planContextText(input(), ['blockers', 'notes'], 8000);
    // As the dialog reads it: the context's marks off the text first.
    const plan = readPastedPlan(withoutMarks(text), TODAY);
    const titles = plan.things.map((x) => [x.title, x.when] as const);
    expect(titles).toEqual([
      ['Keller aufräumen', { kind: 'none' }], // „Noch offen:“ comes first and reads as „ohne Tag“
      ['Steuerordner sortieren', { kind: 'day', date: TODAY }],
      ['Miete überweisen', { kind: 'day', date: TODAY }],
      ['Bad putzen', { kind: 'day', date: addDay(1) }],
      ['Pfand wegbringen', { kind: 'week' }],
      ['Fenster putzen', { kind: 'later' }],
    ]);
    // „Heute:“, „frei:“, „belegt:“ never became things.
    for (const x of plan.things) expect(x.title).not.toMatch(/^(Heute|frei|belegt)/);
    expect(plan.things.find((x) => x.title.startsWith('Steuerordner'))?.minutes).toBe(45);
  });
});

describe('planContextText – awkward titles and meta lines through the reader', () => {
  const AWKWARD = [
    '30 Min joggen',
    'Ziel: Wohnung frei',
    '18:00 Training',
    'Feier · fest vorbereiten',
  ];
  const awkward = (): PlanContextInput => ({
    today: TODAY,
    days: [
      {
        date: TODAY,
        free: 120,
        over: 45,
        off: false,
        taken: [{ min: 30, label: BLOCKER }],
        goal: GOAL,
        things: [
          { title: AWKWARD[0]!, minutes: 30 },
          { title: AWKWARD[1]!, minutes: 15 },
          { title: AWKWARD[2]!, minutes: 60 },
        ],
      },
      {
        date: addDay(1),
        free: 200,
        off: false,
        taken: [],
        things: [{ title: AWKWARD[3]!, minutes: 25, locked: true }],
      },
    ],
    week: [],
    open: [],
    later: [],
  });

  it('come back as the same titles on the same days, with their minutes', () => {
    const { text } = planContextText(awkward(), [], 8000);
    // As the dialog reads it: the context's marks off the text first.
    const plan = readPastedPlan(withoutMarks(text), TODAY);
    expect(plan.things.map((x) => [x.title, x.when, x.minutes])).toEqual([
      [AWKWARD[0], { kind: 'day', date: TODAY }, 30],
      [AWKWARD[1], { kind: 'day', date: TODAY }, 15],
      [AWKWARD[2], { kind: 'day', date: TODAY }, 60],
      [AWKWARD[3], { kind: 'day', date: addDay(1) }, 25],
    ]);
  });

  it('an over-full day says by how much, on a meta line the reader skips', () => {
    const { text } = planContextText(awkward(), [], 8000);
    const line = tPlanner.chatText.over(45);
    expect(text).toContain(line);
    const plan = readPastedPlan(text, TODAY);
    expect(plan.things.some((x) => x.title.includes(line) || /zu viel/.test(x.title))).toBe(false);
    expect(plan.skipped).toBeGreaterThan(0);
    const without = planContextText(
      { ...awkward(), days: [{ ...awkward().days[0]!, over: 0 }] },
      [],
      8000,
    );
    expect(without.text).not.toContain(line);
  });

  it('with the goals switch on the goal line is not the paste’s goal', () => {
    const { text } = planContextText(awkward(), ['notes', 'blockers'], 8000);
    expect(text).toContain(tPlanner.chatText.goal(GOAL));
    const plan = readPastedPlan(withoutMarks(text), TODAY);
    expect(plan.goal).toBeUndefined();
    expect(plan.things.map((x) => x.title)).toEqual(AWKWARD);
  });
});

describe('planContextInput', () => {
  it('lists a thing once (its first day) and keeps the instructions free of data', () => {
    const row = (itemKey: string, title: string, minutes: number) =>
      ({ itemKey, title, minutes, entry: {}, approx: false }) as never;
    const day = (date: string, rows: unknown[]) =>
      ({ date, free: 100, off: false, blockers: [], rows, routines: [], row: undefined }) as never;
    const result = planContextInput(
      {
        days: [
          day(TODAY, [row('todos:a', 'Teil A', 30)]),
          day(addDay(1), [row('todos:a', 'Teil A', 20)]),
        ],
        waiting: [],
        open: [],
      },
      [],
      TODAY,
    );
    expect(result.days[0]!.things).toEqual([{ title: 'Teil A', minutes: 50 }]);
    expect(result.days[1]!.things).toEqual([]);
    expect(PLAN_INSTRUCTIONS).not.toMatch(/Steuerordner|Zahnarzt/);
  });
});

describe('proposal.detect', () => {
  const detect = source.proposal!.detect!;

  it('is true for a model-style answer with day headings and bullets', () => {
    expect(
      detect(
        'Gern, hier ist ein Vorschlag:\n\nMontag 7.12.:\n- Steuerordner sortieren (45 Min)\n\nDienstag 8.12.:\n- Bad putzen (30 Min)',
      ),
    ).toBe(true);
    expect(detect('Morgen:\n- Bad putzen (30 Min)')).toBe(true);
  });

  it('is false for plain prose and for a two-line answer that is no plan', () => {
    expect(detect('Das kann ich nicht beurteilen.')).toBe(false);
    expect(detect('Gern geholfen.\nSag Bescheid, wenn du noch etwas brauchst.')).toBe(false);
    // A list without any day or „Nächste Wochen“ heading proposes nothing to place.
    expect(detect('Ein paar Ideen:\n- Bad putzen\n- Keller aufräumen')).toBe(false);
  });
});

describe('withoutMarks', () => {
  it('strips „· fest“ and „· fällig …“ and nothing else', () => {
    expect(withoutMarks('- Miete überweisen (10 Min) · fest')).toBe('- Miete überweisen (10 Min)');
    expect(withoutMarks('- Bad putzen (30 Min) · fällig 10.12.')).toBe('- Bad putzen (30 Min)');
    expect(withoutMarks('- A · fest · fällig 9.12.')).toBe('- A');
    expect(withoutMarks('- Wort · festlich (5 Min)')).toBe('- Wort · festlich (5 Min)');
    expect(withoutMarks('- Bad putzen (30 Min)')).toBe('- Bad putzen (30 Min)');
  });
});
