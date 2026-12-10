// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { getMeta } from '@/core/db/metaKv';
import { createCollectionRepo } from '@/core/db/repo';
import { getManifest } from '@/core/modules/registry';
import { setSettings } from '@/core/settings/settings';
import { setNow } from '@/core/time/now';
import { assignmentRepo, itemRepo } from '../repo';
import { modeOf, rememberRoom, ROOM_FOLD_KEY } from '../room';
import { PASS_KNOWN_KEY } from '../pass';
import PlannerPage from '../routes/PlannerPage';
import { PLANNER_SCOPE } from '../settings';
import { foreignMeta, written } from './metaSpy';

// Planner day room, package 1a: the room holds only its day; the overview's rows on today and later are links into it.
// Monday 2026-11-09, invented data.
const NOW = new Date(2026, 10, 9, 10, 0).getTime();
const TODAY = '2026-11-09';
const taskRepo = createCollectionRepo(getManifest('todos')!, 'task');

function Where() {
  const l = useLocation();
  return <output data-testid="where">{`${l.pathname}${l.search}`}</output>;
}
const at = () => screen.getByTestId('where').textContent;
const draw = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Where />
      <PlannerPage />
    </MemoryRouter>,
  );

const keys: Record<string, string> = {};
async function thing(title: string, date: string | undefined, order = 0) {
  const task = await taskRepo.create({
    listId: 'inbox',
    title,
    done: false,
    priority: 0,
    order,
    estimateMin: 10,
  });
  keys[title] = `todos:${task.id}`;
  if (date)
    await assignmentRepo.upsert(`todos:${task.id}#0`, {
      itemKey: `todos:${task.id}`,
      k: 0,
      of: 1,
      date,
      minutes: 10,
      order,
      reason: 'new',
    });
}

beforeEach(async () => {
  setNow(() => NOW);
  // The room remembered by an earlier test of this file (memory of the run) is forgotten.
  rememberRoom(TODAY, '');
  for (const t of db.tables) await t.clear();
  await db.table('_modules').put({
    id: 'todos',
    enabled: true,
    dataPolicy: null,
    createdAt: 1,
    updatedAt: 1,
    deviceId: 't',
    deletedAt: null,
    _f: {},
  });
  await thing('Heute A', TODAY, 0);
  await thing('Heute B', TODAY, 1);
  await thing('Morgen C', '2026-11-10');
  await thing('Ohne Tag D', undefined);
  await thing('Vorher E', '2026-11-04');
});
afterEach(() => setNow());

describe('the day room', () => {
  it('holds only its day: no row of another day, no band, tabs, „Noch ohne Tag“, „Frist vorbei“', async () => {
    draw(`/planner?day=${TODAY}`);
    const room = await screen.findByTestId(`day-${TODAY}`);
    await within(room).findByText('Heute B');
    // Next step, then „Heute noch“, each a labelled region in DOM order.
    const next = within(room).getByRole('region', { name: 'Als Nächstes' });
    const later = within(room).getByRole('region', { name: /^Heute noch/ });
    expect(within(next).getByText('Heute A')).toBeInTheDocument();
    expect(within(later).getByText('Heute B')).toBeInTheDocument();
    expect(next.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Nothing of another day in the whole page – but the plan rest of a passed day is today's (QA 8 H3), said as such.
    const rowKeys = [...document.querySelectorAll('[data-row-key]')].map((r) =>
      r.getAttribute('data-row-key'),
    );
    expect(rowKeys.sort()).toEqual([keys['Heute A'], keys['Heute B']].sort());
    // The rest stands behind „n weitere“ until it is opened.
    expect(within(later).queryByText('Vorher E')).toBeNull();
    fireEvent.click(within(later).getByTestId('room-more'));
    expect(await within(later).findByText('Vorher E')).toBeInTheDocument();
    expect(within(later).getByText('offen von Mi')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Woche' })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Ansicht' })).toBeNull();
    expect(screen.queryByText('Noch ohne Tag')).toBeNull();
    expect(screen.queryByTestId('planner-late')).toBeNull();
    expect(screen.queryByTestId('open-line')).toBeNull();
    // The room keeps the tick; previous day is not offered on today.
    expect(within(room).getByRole('checkbox', { name: 'Erledigt: Heute A' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Voriger Tag' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Nächster Tag' })).toBeInTheDocument();
    // At most one hint.
    expect(screen.queryAllByTestId('room-hint').length).toBeLessThanOrEqual(1);
  });

  it('a day with only the plan rest shows one line, not a next-step card', async () => {
    for (const title of ['Heute A', 'Heute B'])
      await db.table('planner_assignment').delete(`${keys[title]}#0`);
    draw(`/planner?day=${TODAY}`);
    const room = await screen.findByTestId(`day-${TODAY}`);
    const fold = await within(room).findByTestId('room-rest-fold');
    expect(fold).toHaveTextContent('offen von früher');
    expect(document.querySelectorAll('[data-row-key]').length).toBe(0);
    fireEvent.click(fold);
    expect(await within(room).findByText('Vorher E')).toBeInTheDocument();
  });

  it('bare /planner opens today’s room; later the same day it returns to the room shown last', async () => {
    const view = draw('/planner');
    await screen.findByTestId(`day-${TODAY}`);
    await waitFor(() => expect(at()).toBe(`/planner?day=${TODAY}`));
    fireEvent.click(screen.getByRole('button', { name: 'Nächster Tag' }));
    await screen.findByTestId('day-2026-11-10');
    view.unmount();
    // Back through the navigation (a module in between): the room of Tuesday, nothing written for it.
    draw('/planner');
    await screen.findByTestId('day-2026-11-10');
    await waitFor(() => expect(at()).toBe('/planner?day=2026-11-10'));
    // Leaving the page with no offer and no pass under way refreshes `planner.passKnown` (day room 3) – nothing else.
    const keys = (await db.table('_meta').toArray()).map((r: { key: string }) => r.key);
    expect(keys.filter((k) => k !== PASS_KNOWN_KEY)).toEqual([]);
  });

  it('with „Planer öffnet mit: Woche“ bare /planner opens this week’s overview', async () => {
    await setSettings(PLANNER_SCOPE, { openWith: 'week' });
    draw('/planner');
    await screen.findByRole('group', { name: 'Woche' });
    await waitFor(() => expect(at()).toBe(`/planner?week=${TODAY}`));
  });

  it('folds after seven rows; „n weitere“ stores only its date', async () => {
    for (let i = 0; i < 7; i++) await thing(`Mehr ${i}`, TODAY, 10 + i);
    draw(`/planner?day=${TODAY}`);
    const room = await screen.findByTestId(`day-${TODAY}`);
    await within(room).findByText('Mehr 4');
    expect(within(room).getAllByRole('checkbox')).toHaveLength(7);
    // Nine of today and the plan rest „Vorher E“ (QA 8 H3).
    const more = within(room).getByRole('button', { name: '3 weitere' });
    const w = await written(async () => {
      fireEvent.click(more);
      await waitFor(() => expect(within(room).getAllByRole('checkbox')).toHaveLength(10));
    });
    expect(w.tables).toEqual([]);
    expect(w.meta).toEqual([ROOM_FOLD_KEY]);
    expect(await getMeta(ROOM_FOLD_KEY)).toBe(TODAY);
  });

  it('a later day has a previous day, R10c when empty, and no start-point', async () => {
    draw('/planner?day=2026-11-12');
    const room = await screen.findByTestId('day-2026-11-12');
    expect(within(room).getByTestId('planner-empty-day')).toHaveTextContent(
      'Noch nichts auf diesem Tag.',
    );
    expect(screen.getByRole('button', { name: 'Voriger Tag' })).toBeInTheDocument();
    expect(screen.queryByTestId('start-point')).toBeNull();
  });
});

describe('the overview', () => {
  it('rows on today and later have no checkbox; every row link opens a room that does not redirect', async () => {
    draw(`/planner?week=${TODAY}`);
    const sheet = await screen.findByTestId(`day-${TODAY}`);
    await within(sheet).findByText('Heute B');
    expect(within(sheet).queryAllByRole('checkbox')).toHaveLength(0);
    fireEvent.click(screen.getByTestId('week-2026-11-10'));
    const tomorrow = await screen.findByTestId('day-2026-11-10');
    expect(within(tomorrow).queryAllByRole('checkbox')).toHaveLength(0);
    // No dead tap: every link into a day is a room, never a redirect back.
    const links = [...document.querySelectorAll<HTMLAnchorElement>('a[href^="/planner?"]')];
    expect(links.length).toBeGreaterThan(0);
    for (const a of links) {
      const search = new URL(a.getAttribute('href')!, 'http://x').searchParams;
      expect(modeOf(search, TODAY).kind).toBe('room');
    }
    // „Noch offen“ keeps its tick (a passed day has no room).
    fireEvent.click(screen.getByRole('button', { name: /Noch offen/ }));
    expect(await screen.findByRole('checkbox', { name: 'Erledigt: Vorher E' })).toBeInTheDocument();
  });

  it('switching modes writes nothing: „Tag öffnen“, the row link, „Woche“, next day', async () => {
    draw(`/planner?week=${TODAY}`);
    const sheet = await screen.findByTestId(`day-${TODAY}`);
    await within(sheet).findByText('Heute B');
    const w = await written(async () => {
      fireEvent.click(within(sheet).getByRole('button', { name: 'Tag öffnen' }));
      await waitFor(() => expect(at()).toBe(`/planner?day=${TODAY}`));
      await screen.findByRole('region', { name: 'Als Nächstes' });
      // The mode heading takes the focus.
      await waitFor(() => expect(document.activeElement).toHaveTextContent('Montag, 9. November'));
      fireEvent.click(screen.getByRole('button', { name: 'Nächster Tag' }));
      await screen.findByTestId('day-2026-11-10');
      fireEvent.click(screen.getByTestId('to-week'));
      await waitFor(() => expect(at()).toBe(`/planner?week=${TODAY}&at=2026-11-10`));
      const day = await screen.findByTestId('day-2026-11-10');
      fireEvent.click(within(day).getByRole('link', { name: /^Morgen C.*Öffnet den Tag\.$/ }));
      await waitFor(() => expect(at()).toBe(`/planner?day=2026-11-10`));
      // The row opened from the overview has the focus in the room – not the day's heading (A11Y).
      await waitFor(() =>
        expect(document.activeElement?.closest('[data-row-key]')).toHaveAttribute(
          'data-row-key',
          keys['Morgen C'],
        ),
      );
      await act(async () => {
        await new Promise((r) => setTimeout(r, 50));
      });
    });
    expect(w.tables.filter((x) => x !== '_outbox')).toEqual([]);
    expect(foreignMeta(w)).toEqual([]);
    expect(w.meta).toEqual([]);
  });
});

describe('QA 7 P5: „Nur das hier …“ on the overload line', () => {
  it('the room’s overload line offers „Vorschlag ansehen“ and „Nur das hier …“; the second starts choosing what stays', async () => {
    await assignmentRepo.update(`${keys['Heute B']}#0`, { minutes: 400 } as never);
    draw(`/planner?day=${TODAY}`);
    const line = await screen.findByTestId('planner-over-line');
    expect(within(line).getByRole('button', { name: 'Vorschlag ansehen' })).toBeInTheDocument();
    fireEvent.click(within(line).getByRole('button', { name: 'Nur das hier …' }));
    expect(await screen.findByText('Tipp an, was heute bleibt.')).toBeInTheDocument();
  });
});

describe('QA 7 P10: the next deadline in the day room', () => {
  it('a thing of another day, due in nine days, is named in one quiet line that opens it', async () => {
    await itemRepo.upsert(keys['Morgen C']!, {
      source: { module: 'todos', id: keys['Morgen C']!.slice('todos:'.length) },
      due: { date: '2026-11-18', hard: true },
      order: 0,
    } as never);
    draw(`/planner?day=${TODAY}`);
    const line = await screen.findByTestId('room-deadline');
    expect(line).toHaveTextContent(/^Nächste Frist: Morgen C · Mi\., 18\.11\./);
    fireEvent.click(within(line).getByRole('button', { name: 'Ansehen' }));
    await waitFor(() => expect(at()).toMatch(/^\/todos/));
  });

  it('no deadline in the next two weeks → no line', async () => {
    draw(`/planner?day=${TODAY}`);
    await screen.findByTestId(`day-${TODAY}`);
    expect(screen.queryByTestId('room-deadline')).toBeNull();
  });
  describe('the view switch row and „Heute“', () => {
    const lastDay = '2026-11-10';
    it('the level bar heads the room and the overview, with Tag | Woche | 4 Wochen', async () => {
      draw(`/planner?day=${TODAY}`);
      const bar = await screen.findByTestId('level-bar');
      expect(within(bar).getByTestId('grid-switch')).toBeInTheDocument();
      expect(within(bar).getByTestId('to-day')).toHaveAttribute('aria-pressed', 'true');
      expect(within(bar).getByTestId('to-week')).toHaveAttribute('aria-pressed', 'false');
      expect(within(bar).getByRole('button', { name: '4 Wochen' })).toBeInTheDocument();
      expect(within(bar).getByTestId('go-today')).toHaveTextContent('Heute');
      fireEvent.click(screen.getByTestId('to-week'));
      await waitFor(() => expect(at()).toBe(`/planner?week=${TODAY}&at=${TODAY}`));
      const bar2 = await screen.findByTestId('level-bar');
      expect(within(bar2).getByTestId('to-week')).toHaveAttribute('aria-pressed', 'true');
      expect(within(bar2).getByTestId('to-day')).toBeInTheDocument();
      expect(within(bar2).getByTestId('go-today')).toBeInTheDocument();
    });

    it("„Heute“ keeps the view (QA 8 H8): the week goes to this week; in another day's room it goes to today", async () => {
      draw(`/planner?week=2026-11-16`);
      await screen.findByTestId('level-bar');
      fireEvent.click(screen.getByTestId('go-today'));
      // Still the week – this week, today picked.
      await waitFor(() => expect(at()).toBe(`/planner?week=${TODAY}&at=${TODAY}`));
      expect(await screen.findByRole('group', { name: 'Woche' })).toBeInTheDocument();
      fireEvent.click(screen.getByTestId('to-day'));
      await waitFor(() => expect(at()).toBe(`/planner?day=${TODAY}`));
      fireEvent.click(await screen.findByRole('button', { name: 'Nächster Tag' }));
      await screen.findByTestId(`day-${lastDay}`);
      await waitFor(() => expect(at()).toBe(`/planner?day=${lastDay}`));
      fireEvent.click(screen.getByTestId('go-today'));
      await waitFor(() => expect(at()).toBe(`/planner?day=${TODAY}`));
    });

    it('in today\'s room „Heute“ carries aria-current="date"; elsewhere it does not', async () => {
      draw(`/planner?day=${TODAY}`);
      const today = await screen.findByTestId('go-today');
      expect(today).toHaveAttribute('aria-current', 'date');
      await screen.findByRole('region', { name: 'Als Nächstes' });
      fireEvent.click(screen.getByRole('button', { name: 'Nächster Tag' }));
      await waitFor(() => expect(at()).toBe(`/planner?day=${lastDay}`));
      expect(screen.getByTestId('go-today')).not.toHaveAttribute('aria-current');
    });

    it("„Woche“ from the room opens that day's week", async () => {
      draw(`/planner?day=${lastDay}`);
      fireEvent.click(await screen.findByTestId('to-week'));
      await waitFor(() => expect(at()).toBe(`/planner?week=${TODAY}&at=${lastDay}`));
    });
  });
});
