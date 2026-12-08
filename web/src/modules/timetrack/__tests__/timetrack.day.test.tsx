// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Stored } from '@/core/db/types';
import { db } from '@/core/db/db';
import { setNow } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { weekColumns } from '../components/Report';
import { dayBlocks, dayRange, daySentence } from '../components/TimerHead';
import { useIdle } from '../idle';
import { getRunning, jobRepo, sessionRepo } from '../repo';
import TimetrackPage from '../routes/TimetrackPage';
import type { Session } from '../schema';

const AT = new Date(2026, 10, 4, 15, 0).getTime(); // Wednesday, 4 Nov 2026, 15:00

const session = (over: Partial<Session> & { id?: string }): Stored<Session> =>
  ({
    id: over.id ?? 's',
    createdAt: 0,
    updatedAt: 0,
    deviceId: 'd',
    date: '2026-11-04',
    startTime: '09:00',
    breakMin: 0,
    ...over,
  }) as Stored<Session>;

const jobs = new Map([
  ['a', { name: 'Website', tone: 0, order: 0 }],
  ['b', { name: 'Buchhaltung', tone: 2, order: 1 }],
]);

describe('day line (Z1)', () => {
  it('places today’s entries by start; a running one ends now, a paused one where it paused', () => {
    const blocks = dayBlocks(
      [
        session({
          id: '2',
          jobId: 'b',
          startTime: '13:00',
          pausedDate: '2026-11-04',
          pausedAt: '14:30',
        }),
        session({ id: '1', jobId: 'a', startTime: '09:00', endTime: '12:30' }),
        session({ id: '3', startTime: '14:40', note: 'Anruf' }),
      ],
      jobs,
      AT,
      'Ohne Projekt',
    );
    expect(blocks.map((b) => [b.id, b.start, b.end, b.tone, b.name, b.running])).toEqual([
      ['1', 540, 750, 0, 'Website', false],
      ['2', 780, 870, 2, 'Buchhaltung', true],
      ['3', 880, 900, undefined, 'Anruf', true],
    ]);
  });

  it('an entry past midnight ends at the day’s edge', () => {
    const [b] = dayBlocks(
      [session({ startTime: '22:00', endDate: '2026-11-05', endTime: '01:00' })],
      jobs,
      AT,
      'Ohne Projekt',
    );
    expect([b?.start, b?.end]).toEqual([1320, 1440]);
  });

  it('spans the working hours 8–18, widened to the first start, the last end and now', () => {
    expect(dayRange([], 15 * 60)).toEqual({ from: 8, to: 18 });
    expect(dayRange([], 20 * 60 + 10)).toEqual({ from: 8, to: 21 });
    const early = dayBlocks([session({ startTime: '06:30', endTime: '07:00' })], jobs, AT, '');
    expect(dayRange(early, 9 * 60)).toEqual({ from: 6, to: 18 });
  });

  it('says the day in one sentence', () => {
    expect(daySentence([], 0)).toBe('Heute noch keine Zeit erfasst.');
    const blocks = dayBlocks(
      [
        session({ id: '1', jobId: 'a', startTime: '09:00', endTime: '12:30' }),
        session({ id: '2', jobId: 'b', startTime: '13:00' }),
      ],
      jobs,
      AT,
      'Ohne Projekt',
    );
    expect(daySentence(blocks, 330)).toBe(
      'Heute 5 Std 30 Min: Website 09:00 bis 12:30 und Buchhaltung seit 13:00.',
    );
  });
});

describe('week bars (Z1)', () => {
  it('adds the minutes of each day per project, in the projects’ order, time without a project last', () => {
    const columns = weekColumns(
      [
        session({ id: '1', date: '2026-11-02', startTime: '13:00', endTime: '14:00' }),
        session({ id: '2', jobId: 'b', date: '2026-11-02', startTime: '10:00', endTime: '11:30' }),
        session({ id: '3', jobId: 'a', date: '2026-11-02', startTime: '08:00', endTime: '09:00' }),
        session({ id: '4', jobId: 'a', date: '2026-11-04', startTime: '14:00' }),
        session({ id: '5', jobId: 'a', date: '2026-11-09', startTime: '08:00', endTime: '09:00' }),
      ],
      jobs,
      '2026-11-02',
      AT,
    );
    expect(columns.map((c) => c.date)).toEqual([
      '2026-11-02',
      '2026-11-03',
      '2026-11-04',
      '2026-11-05',
      '2026-11-06',
      '2026-11-07',
      '2026-11-08',
    ]);
    expect(columns[0]).toEqual({
      date: '2026-11-02',
      minutes: 210,
      parts: [
        { key: 'a', tone: 0, minutes: 60 },
        { key: 'b', tone: 2, minutes: 90 },
        { key: '', minutes: 60 },
      ],
    });
    // The running entry counts up to now; the next week stays out.
    expect(columns[2]?.minutes).toBe(60);
    expect(columns.reduce((sum, c) => sum + c.minutes, 0)).toBe(270);
  });
});

describe('Time tracking page, "Heute" (Z1)', () => {
  const draw = (url = '/timetrack') =>
    render(
      <MemoryRouter initialEntries={[url]}>
        <TimetrackPage />
      </MemoryRouter>,
    );

  beforeEach(async () => {
    setNow(() => AT);
    for (const t of ['client', 'job', 'session']) await db.table(`timetrack_${t}`).clear();
    useIdle.getState().clear();
    useUiStore.setState({ pictures: 'playful' });
  });
  afterEach(() => {
    cleanup();
    setNow();
    useUiStore.setState({ pictures: 'playful' });
  });

  async function twoJobs() {
    const a = await jobRepo.create({ name: 'Website', tone: 0, billable: true, order: 0 });
    const b = await jobRepo.create({ name: 'Buchhaltung', tone: 2, billable: true, order: 1 });
    await sessionRepo.create({
      jobId: a.id,
      date: '2026-11-04',
      startTime: '09:00',
      endTime: '10:30',
      breakMin: 0,
    });
    await sessionRepo.create({
      jobId: a.id,
      date: '2026-11-02',
      startTime: '09:00',
      endTime: '11:00',
      breakMin: 0,
    });
    return { a, b };
  }

  it('shows the day line, a tile per project with today and the week, and the week bars', async () => {
    await twoJobs();
    draw();
    const line = await screen.findByRole('img', {
      name: /^Heute 1 Std 30 Min: Website 09:00 bis 10:30/,
    });
    expect(line).toBeVisible();
    const tile = (await screen.findByRole('button', { name: 'Website starten' })).closest('li')!;
    expect(tile).toHaveTextContent('heute 1 Std 30 Min');
    expect(tile).toHaveTextContent('Woche 3 Std 30 Min');
    const week = screen.getByTestId('week-bars');
    expect(within(week).getByRole('heading')).toHaveTextContent('Diese Woche3 Std 30 Min');
    const days = within(week).getAllByRole('listitem');
    const none = '–nichts erfasst';
    expect(days.map((d) => d.textContent)).toEqual([
      'Mo2 h',
      `Di${none}`,
      'Mi1 h 30',
      `Do${none}`,
      `Fr${none}`,
      `Sa${none}`,
      `So${none}`,
    ]);
    expect(days[2]).toHaveAttribute('aria-current', 'date');
  });

  it('"Bilder: Aufgeräumt" keeps the day as its sentence and the week as words, without bars', async () => {
    await twoJobs();
    useUiStore.setState({ pictures: 'tidy' });
    draw();
    expect(await screen.findByText('Heute 1 Std 30 Min: Website 09:00 bis 10:30.')).toBeVisible();
    expect(screen.queryByRole('img', { name: /^Heute/ })).toBeNull();
    const week = screen.getByTestId('week-bars');
    expect(within(week).getAllByRole('listitem')[0]).toHaveTextContent('Mo2 h');
    expect(week.querySelector('[aria-hidden="true"] i')).toBeNull();
  });

  it('the running timer is the hero: time, icon controls, and „Projekt wechseln“ starts another project', async () => {
    const { a, b } = await twoJobs();
    await sessionRepo.create({ jobId: a.id, date: '2026-11-04', startTime: '13:45', breakMin: 0 });
    draw();
    const hero = await screen.findByTestId('running-card');
    expect(within(hero).getByTestId('running-time')).toHaveTextContent('1:15:00');
    expect(within(hero).getByRole('button', { name: 'Pause' })).toBeVisible();
    expect(within(hero).getByRole('button', { name: 'Stopp' }).className).toMatch(/primary/);
    // The running project's tile says so and starts nothing.
    expect(screen.queryByRole('button', { name: 'Website starten' })).toBeNull();
    const toggle = within(hero).getByRole('button', { name: 'Projekt wechseln' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(within(hero).getByRole('button', { name: 'Zu Buchhaltung wechseln' }));
    await waitFor(async () => expect((await getRunning())?.jobId).toBe(b.id));
    const ended = (await sessionRepo.active().toArray()).find(
      (s) => s.jobId === a.id && s.startTime === '13:45',
    );
    expect(ended?.endTime).toBe('15:00');
  });
});
