// @vitest-environment jsdom
/**
 * Living scenes, package 7, and pictures round 2, package 3: the lampions at the fence – one per birthday within 30
 * days (handoff 3), the card's lines.
 */
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { setNow } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { PictureKindContext, type PictureKind } from '@/ui/scene';
import { resetPictureVars } from '@/ui/scene/usePictureVars';
import { addDaysStr } from '@/core/time/dates';
import { t } from '@/strings';
import { spotScene } from '@/ui/scene/pictures';
import { party } from '@/ui/scene/spots/party';
import { skyGrid } from '@/ui/scene/testing';
import { birthdaysSoon, daysUntil } from '../logic';
import { partyVars } from '../picture';
import { giftRepo, personRepo } from '../repo';
import NextBirthdaysWidget from '../widgets/NextBirthdaysWidget';

const DAY = '2026-06-10';
const born = (month: number, day: number) => ({ birthday: { month, day } });

describe('partyVars – the table of handoff 3 §1 (pictures round 2)', () => {
  it.each([
    ['nobody', [], 0, null],
    ['nobody with a birthday', [{}], 0, null],
    ['one in 19 days', [born(6, 29)], 1, 19],
    ['one more than 30 days away: not counted, still the nearest', [born(7, 20)], 0, 40],
    ['one in 31 days: not counted', [born(7, 11)], 0, 31],
    ['one in exactly 30 days: counted', [born(7, 10)], 1, 30],
    ['in a week', [born(6, 17)], 1, 7],
    ['tomorrow', [born(6, 11)], 1, 1],
    ['today', [born(6, 10)], 1, 0],
    ['two on the same day: two lampions', [born(6, 15), born(6, 15)], 2, 5],
    ['today and one in three days: days 0', [born(6, 13), born(6, 10)], 2, 0],
    ['yesterday: next year', [born(6, 9)], 0, 364],
  ] as const)('%s', (_, people, soon, days) => {
    expect(partyVars(people, DAY)).toEqual({ soon, days });
  });
  it('seven within 30 days: six lampions, the texts say 7', () => {
    // 11, 14, 19, 22, 30 June, 5 and 10 July: 1 … 30 days ahead
    const seven = [
      born(6, 11),
      born(6, 14),
      born(6, 19),
      born(6, 22),
      born(6, 30),
      born(7, 5),
      born(7, 10),
    ];
    expect(partyVars(seven, DAY)).toEqual({ soon: 6, days: 1 });
    expect(birthdaysSoon(seven, DAY)).toBe(7);
    expect(t.people.picture.soon(7)).toBe('7 Geburtstage in den nächsten 30 Tagen');
    expect(t.people.widgetSoon(7)).toBe('7 Geburtstage in 30 Tagen');
  });
  it('29 February: as daysUntil handles it (28 February in a common year)', () => {
    const leap = [{ birthday: { month: 2, day: 29 } }];
    expect(partyVars(leap, '2027-02-10')).toEqual({ soon: 1, days: 18 });
    expect(partyVars(leap, '2027-02-28')).toEqual({ soon: 1, days: 0 });
    expect(partyVars(leap, '2028-02-28')).toEqual({ soon: 1, days: 1 });
    expect(partyVars(leap, '2027-01-29')).toEqual({ soon: 1, days: 30 });
    expect(partyVars(leap, '2027-01-28')).toEqual({ soon: 0, days: 31 });
  });
  it('lights at midnight by time alone: the next day is one less, the day itself 0', () => {
    expect(partyVars([born(6, 11)], '2026-06-10')).toEqual({ soon: 1, days: 1 });
    expect(partyVars([born(6, 11)], '2026-06-11')).toEqual({ soon: 1, days: 0 });
  });
  it('rule 3: walking the date forward never takes a lampion before its birthday has passed', () => {
    const people: { birthday?: { month: number; day: number } }[] = [
      born(6, 20),
      born(7, 2),
      born(7, 2),
      born(8, 1),
      {},
      born(12, 24),
    ];
    let prev = partyVars(people, '2026-06-01');
    for (let k = 1; k <= 400; k++) {
      const day = addDaysStr('2026-06-01', k);
      const yesterday = addDaysStr(day, -1);
      const v = partyVars(people, day);
      if (v.soon < prev.soon) {
        // the lampions that went: exactly the birthdays of yesterday
        const passed = people.filter((p) => p.birthday && daysUntil(p.birthday, yesterday) === 0);
        expect(prev.soon - v.soon, day).toBe(Math.min(prev.soon, passed.length));
      }
      prev = v;
    }
  });
  it('carries two numbers and no string: no name, no age, no date', () => {
    const v = partyVars([{ birthday: { month: 6, day: 12, year: 1990 } }], DAY);
    expect(Object.keys(v).sort()).toEqual(['days', 'soon']);
    expect(Object.values(v).every((x) => x === null || typeof x === 'number')).toBe(true);
    // @ts-expect-error a name never reaches the picture
    const bad: ReturnType<typeof partyVars> = { soon: 1, days: 'Oma' };
    expect(bad).toBeDefined();
  });
  it('two different sets of people with the same two numbers draw a byte-equal picture', () => {
    const a = partyVars(
      [{ birthday: { month: 6, day: 15, year: 1950 } }, born(6, 28), born(12, 1)],
      DAY,
    );
    const b = partyVars([born(6, 15), { birthday: { month: 7, day: 1, year: 2001 } }, {}], DAY);
    expect(a).toEqual(b);
    const sky = skyGrid()[0]!;
    expect(spotScene(sky, 'party', party, a, [364, 112]).inner).toBe(
      spotScene(sky, 'party', party, b, [364, 112]).inner,
    );
  });
});

class RO {
  constructor(private cb: () => void) {}
  observe() {
    this.cb();
  }
  disconnect() {}
}
const card = (kind: PictureKind) => (
  <MemoryRouter>
    <PictureKindContext.Provider value={kind}>
      <NextBirthdaysWidget />
    </PictureKindContext.Provider>
  </MemoryRouter>
);

describe('the birthday widget with its lampions', () => {
  beforeEach(async () => {
    setNow(() => new Date(`${DAY}T10:00:00`).getTime());
    await db.table('people_person').clear();
    resetPictureVars();
    vi.stubGlobal('ResizeObserver', RO);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 336,
      height: 269,
      top: 0,
      left: 0,
      right: 336,
      bottom: 269,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    useUiStore.getState().setPictures('playful');
    useUiStore.getState().setPictureShown('people', true);
    await personRepo.create({ name: 'Mila', tags: [], birthday: { month: 6, day: 10 } });
  });
  afterEach(() => {
    cleanup();
    setNow();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('hangs one glowing lampion for the one birthday today, with pennants, without a celebration', async () => {
    render(card('scene'));
    const pic = await screen.findByTestId('card-picture');
    expect(pic).toHaveAttribute('data-spot', 'party');
    await waitFor(() => expect(pic.querySelectorAll('[data-part="lampion"]')).toHaveLength(1));
    expect(pic.querySelectorAll('[data-part="lampion-glow"]')).toHaveLength(1);
    expect(pic.querySelectorAll('[data-part="pennant"]')).toHaveLength(5);
    expect(pic.querySelector('[data-new]')).toBeNull();
    // the name stays text in the card's rows, never in the picture
    expect(screen.getByText('Mila')).toBeInTheDocument();
    expect(pic.innerHTML).not.toContain('Mila');
  });

  it('"Aufgeräumt" renders the card as before the package', async () => {
    const before = render(card('none'));
    await screen.findByText('Mila');
    const plain = before.container.innerHTML;
    before.unmount();
    useUiStore.getState().setPictures('tidy');
    const r = render(card('scene'));
    await screen.findByText('Mila');
    expect(r.container.querySelector('[data-card-picture]')).toBeNull();
    expect(r.container.innerHTML).toBe(plain);
  });
});

/** Handoff 3 §2: the card's summary counts the birthdays within 30 days, the last line carries the open gifts. */
describe("the birthday card's lines (pictures round 2)", () => {
  beforeEach(async () => {
    setNow(() => new Date(`${DAY}T10:00:00`).getTime());
    await db.table('people_person').clear();
    await db.table('people_gift').clear();
    useUiStore.getState().setPictures('tidy');
  });
  afterEach(() => {
    cleanup();
    setNow();
  });
  const person = async (name: string, month: number, day: number) =>
    (await personRepo.create({ name, tags: [], birthday: { month, day } })).id;
  const gift = async (personId: string, n: number) => {
    for (let i = 0; i < n; i++)
      await giftRepo.create({ personId, title: `Idee ${i}`, status: 'idea' });
  };
  const lines = (c: HTMLElement) => [...c.querySelectorAll('p')].map((p) => p.textContent);

  it('no birthday within 30 days, no gift: no summary, no last line', async () => {
    await person('Ari', 9, 1);
    const r = render(card('none'));
    await screen.findByText('Ari');
    expect(lines(r.container)).toEqual([]);
  });
  it('birthdays and no gift: the summary alone', async () => {
    await person('Ari', 6, 12);
    await person('Bo', 7, 1);
    await person('Cleo', 9, 1);
    const r = render(card('none'));
    await screen.findByText('Ari');
    expect(lines(r.container)).toEqual(['2 Geburtstage in 30 Tagen']);
  });
  it('no birthday within 30 days but gifts: the gifts part alone in the last line', async () => {
    const id = await person('Ari', 9, 1);
    await gift(id, 2);
    const r = render(card('none'));
    await screen.findByText('Ari');
    expect(lines(r.container)).toEqual(['2 Geschenke offen']);
  });
  it('more people than rows (m: 5) and gifts: both parts in the last line', async () => {
    const id = await person('Ari', 6, 10);
    await person('Gunda', 10, 3);
    for (const [n, d] of [
      ['Bo', 20],
      ['Cleo', 25],
      ['Dana', 28],
      ['Emil', 29],
      ['Fritzi', 30],
    ] as const)
      await person(n, 6, d);
    await gift(id, 1);
    const r = render(card('none'));
    await screen.findByText('Ari');
    expect(lines(r.container)).toEqual([
      '6 Geburtstage in 30 Tagen',
      `${t.widgets.more(2)} · 1 Geschenk offen`,
    ]);
  });
});
