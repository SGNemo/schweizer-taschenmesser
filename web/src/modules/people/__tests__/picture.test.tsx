// @vitest-environment jsdom
/**
 * Pictures round 2, package 3: the birthday card's lines. QA round 7 took the lampions away (no state the list does
 * not show): the card has no picture, also under "Verspielt" with a scene kind.
 */
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setNow } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { PictureKindContext, type PictureKind } from '@/ui/scene';
import { t } from '@/strings';
import { getManifest } from '@/core/modules/registry';
import { giftRepo, personRepo } from '../repo';
import NextBirthdaysWidget from '../widgets/NextBirthdaysWidget';

const DAY = '2026-06-10';

const card = (kind: PictureKind) => (
  <MemoryRouter>
    <PictureKindContext.Provider value={kind}>
      <NextBirthdaysWidget />
    </PictureKindContext.Provider>
  </MemoryRouter>
);

describe('the birthday card without lampions (QA round 7)', () => {
  beforeEach(async () => {
    setNow(() => new Date(`${DAY}T10:00:00`).getTime());
    await db.table('people_person').clear();
    useUiStore.getState().setPictures('playful');
  });
  afterEach(() => {
    cleanup();
    setNow();
  });

  it('declares no picture and draws none, also under "Verspielt" with a scene kind', async () => {
    expect(getManifest('people')?.widgets?.find((w) => w.id === 'next')?.picture).toBeUndefined();
    await personRepo.create({ name: 'Mila', tags: [], birthday: { month: 6, day: 10 } });
    const r = render(card('scene'));
    await screen.findByText('Mila');
    expect(r.container.querySelector('[data-card-picture]')).toBeNull();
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
