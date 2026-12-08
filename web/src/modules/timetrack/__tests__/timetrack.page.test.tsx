// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { HeroContext, EMPTY_HERO } from '@/core/shell/heroContext';
import { setNow } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { useIdle } from '../idle';
import { getRunning, jobRepo, sessionRepo } from '../repo';
import TimetrackPage from '../routes/TimetrackPage';

const draw = (url = '/timetrack') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <TimetrackPage />
    </MemoryRouter>,
  );
/** The page with real head slots (figure, signature) the page portals into. */
function Head({ children }: { children: ReactNode }) {
  const [figure, setFigure] = useState<HTMLElement | null>(null);
  const [signature, setSignature] = useState<HTMLElement | null>(null);
  return (
    <HeroContext.Provider value={{ ...EMPTY_HERO, figure, signature }}>
      <div ref={setFigure} />
      <div ref={setSignature} />
      {children}
    </HeroContext.Provider>
  );
}
const drawHead = (url = '/timetrack') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Head>
        <TimetrackPage />
      </Head>
    </MemoryRouter>,
  );
const job = () =>
  jobRepo.create({ name: 'Website', tone: 0, billable: true, rateCents: 6000, order: 0 });

beforeEach(async () => {
  setNow(() => new Date(2026, 10, 3, 10, 0).getTime());
  for (const t of ['client', 'job', 'session']) await db.table(`timetrack_${t}`).clear();
  useIdle.getState().clear();
});
afterEach(() => {
  cleanup();
  useUiStore.setState({ pictures: 'playful' });
  setNow();
});

describe('Time tracking page', () => {
  it('starts with an empty state that asks for a project', async () => {
    draw();
    expect(await screen.findByText(/Noch keine Projekte/)).toBeVisible();
  });

  it('the empty page says one thing with one filled step; idle and day texts wait for a project (U10)', async () => {
    draw();
    const empty = await screen.findByTestId('timetrack-empty');
    const step = within(empty).getByRole('button', { name: 'Projekt eintragen' });
    expect(step.className).toMatch(/primary/);
    expect(screen.queryByText('Nichts läuft.')).toBeNull();
    expect(screen.queryByText('Heute noch keine Zeit erfasst.')).toBeNull();
    expect(screen.getByRole('button', { name: 'Zeit eintragen' }).className).not.toMatch(/primary/);
  });

  it('a running session without a project still shows the running card next to the empty state', async () => {
    await sessionRepo.create({ date: '2026-11-03', startTime: '09:00', breakMin: 0 });
    draw();
    const card = await screen.findByTestId('running-card');
    expect(within(card).getByRole('button', { name: 'Stopp' })).toBeVisible();
    expect(within(card).getByRole('button', { name: 'Pause' })).toBeVisible();
    expect(screen.getByTestId('timetrack-empty')).toBeVisible();
  });

  it('with a project the idle line and the day list are back', async () => {
    await job();
    draw();
    expect(await screen.findByText('Nichts läuft.')).toBeVisible();
    expect(screen.getByText('Heute noch keine Zeit erfasst.')).toBeVisible();
    expect(screen.queryByTestId('timetrack-empty')).toBeNull();
  });

  it('one click on a project starts the timer, Stopp ends it', async () => {
    const j = await job();
    draw();
    await userEvent.click(await screen.findByRole('button', { name: 'Website starten' }));
    await waitFor(async () => expect((await getRunning())?.jobId).toBe(j.id));
    const card = await screen.findByTestId('running-card');
    await userEvent.click(within(card).getByRole('button', { name: 'Stopp' }));
    await waitFor(async () => expect(await getRunning()).toBeUndefined());
    expect((await sessionRepo.active().toArray())[0]?.startTime).toBe('10:00');
  });

  it('starting another project stops the running one', async () => {
    const a = await job();
    await jobRepo.create({ name: 'Buchhaltung', tone: 1, billable: true, order: 1 });
    draw();
    await userEvent.click(await screen.findByRole('button', { name: 'Website starten' }));
    await waitFor(async () => expect((await getRunning())?.jobId).toBe(a.id));
    setNow(() => new Date(2026, 10, 3, 11, 0).getTime());
    await userEvent.click(screen.getByRole('button', { name: 'Buchhaltung starten' }));
    await waitFor(async () => {
      const all = await sessionRepo.active().toArray();
      expect(all).toHaveLength(2);
      expect(all.filter((s) => !s.endTime)).toHaveLength(1);
      expect(all.find((s) => s.jobId === a.id)?.endTime).toBe('11:00');
    });
  });

  it('the idle question changes nothing until a choice is made; "als Pause abziehen" books the gap', async () => {
    const j = await job();
    const s = await sessionRepo.create({
      jobId: j.id,
      date: '2026-11-03',
      startTime: '09:00',
      breakMin: 0,
    });
    draw();
    await screen.findByTestId('running-card');
    act(() => useIdle.getState().ask(new Date(2026, 10, 3, 9, 30).getTime(), 30));
    expect(await screen.findByTestId('idle-prompt')).toBeVisible();
    expect((await sessionRepo.get(s.id))?.breakMin).toBe(0);
    await userEvent.click(screen.getByRole('button', { name: 'Als Pause abziehen' }));
    await waitFor(async () => expect((await sessionRepo.get(s.id))?.breakMin).toBe(30));
    expect(screen.queryByTestId('idle-prompt')).toBeNull();
  });

  it('"Dort stoppen, wo ich weg war" ends the session at the last input', async () => {
    const j = await job();
    const s = await sessionRepo.create({
      jobId: j.id,
      date: '2026-11-03',
      startTime: '09:00',
      breakMin: 0,
    });
    draw();
    await screen.findByTestId('running-card');
    act(() => useIdle.getState().ask(new Date(2026, 10, 3, 9, 40).getTime(), 20));
    await userEvent.click(
      await screen.findByRole('button', { name: 'Dort stoppen, wo ich weg war' }),
    );
    await waitFor(async () => expect((await sessionRepo.get(s.id))?.endTime).toBe('09:40'));
  });

  it('the report adds the day up with the amount in whole cents', async () => {
    const j = await job();
    await sessionRepo.create({
      jobId: j.id,
      date: '2026-11-03',
      startTime: '08:00',
      endTime: '10:15',
      breakMin: 0,
    });
    draw('/timetrack?view=report');
    expect(await screen.findByTestId('report-total')).toHaveTextContent('2 Std 15 Min');
    expect(screen.getByTestId('report-amount')).toHaveTextContent('135,00');
  });

  it('the running hero switches project through "Wechseln"', async () => {
    const a = await job();
    const b = await jobRepo.create({ name: 'Buchhaltung', tone: 1, billable: true, order: 1 });
    await sessionRepo.create({ jobId: a.id, date: '2026-11-03', startTime: '09:00', breakMin: 0 });
    draw();
    const card = await screen.findByTestId('running-card');
    expect(within(card).getByTestId('running-time')).toBeVisible();
    expect(within(card).getByTestId('day-timeline')).toBeVisible();
    expect(within(card).getByRole('button', { name: 'Pause' })).toBeVisible();
    expect(within(card).getByRole('button', { name: 'Stopp' })).toBeVisible();
    await userEvent.click(within(card).getByRole('button', { name: 'Projekt wechseln' }));
    const dialog = await screen.findByRole('dialog', { name: 'Wechseln zu' });
    expect(within(dialog).queryByRole('button', { name: 'Website' })).toBeNull();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Buchhaltung' }));
    await waitFor(async () => expect((await getRunning())?.jobId).toBe(b.id));
    const all = await sessionRepo.active().toArray();
    expect(all).toHaveLength(2);
    expect(all.find((s) => s.jobId === a.id)?.endTime).toBe('10:00');
  });

  it('tiles show today and week chips; the running tile has no start button but "Läuft"', async () => {
    const a = await job();
    await jobRepo.create({ name: 'Buchhaltung', tone: 1, billable: true, order: 1 });
    await sessionRepo.create({
      jobId: a.id,
      date: '2026-11-03',
      startTime: '08:00',
      endTime: '09:00',
      breakMin: 0,
    });
    await sessionRepo.create({
      jobId: a.id,
      date: '2026-11-03',
      startTime: '09:30',
      breakMin: 0,
    });
    draw();
    await screen.findByRole('button', { name: 'Buchhaltung starten' });
    const list = screen.getByRole('list', { name: 'Projekte' });
    expect(within(list).queryByRole('button', { name: 'Website starten' })).toBeNull();
    expect(within(list).getByRole('button', { name: 'Buchhaltung starten' })).toBeVisible();
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(within(items[0]!).getByText('Läuft')).toBeVisible();
    for (const li of items) {
      expect(within(li).getByText(/^Heute /)).toBeVisible();
      expect(within(li).getByText(/^Woche /)).toBeVisible();
    }
  });

  it('on "Heute" the head figure says the day total while a timer runs', async () => {
    const j = await job();
    await sessionRepo.create({ jobId: j.id, date: '2026-11-03', startTime: '09:00', breakMin: 0 });
    drawHead();
    await screen.findByTestId('running-card');
    const figure = await screen.findByTestId('timetrack-figure');
    // The testid sits on the value; the label is its sibling in the same block.
    const block = figure.parentElement!;
    await waitFor(() => expect(within(block).getByText('Heute')).toBeVisible());
    expect(block).not.toHaveTextContent('Website');
    expect(figure).toHaveTextContent('1:00');
  });

  it('the report view has no timer head', async () => {
    await job();
    drawHead();
    expect(await screen.findByTestId('timer-head')).toBeVisible();
    cleanup();
    await sessionRepo.create({
      jobId: (await jobRepo.active().toArray())[0]!.id,
      date: '2026-11-03',
      startTime: '08:00',
      endTime: '09:00',
      breakMin: 0,
    });
    drawHead('/timetrack?view=report');
    await screen.findByTestId('report-total');
    expect(screen.queryByTestId('timer-head')).toBeNull();
  });

  it('under "Bilder: Aufgeräumt" the day bar is a sentence and the week has no bars', async () => {
    const j = await job();
    await sessionRepo.create({
      jobId: j.id,
      date: '2026-11-03',
      startTime: '09:30',
      endTime: '11:30',
      breakMin: 0,
    });
    useUiStore.setState({ pictures: 'tidy' });
    const { container } = draw();
    const line = await screen.findByTestId('day-timeline');
    expect(line.tagName).toBe('P');
    await waitFor(() => expect(line).toHaveTextContent('Heute: 09:30–11:30 Website'));
    expect(screen.getByTestId('week-bars')).toBeVisible();
    expect(container.querySelector('[class*="weekBar"]')).toBeNull();
  });

  it('tidy and nothing tracked: the day sentence says so', async () => {
    await job();
    useUiStore.setState({ pictures: 'tidy' });
    draw();
    expect(await screen.findByTestId('day-timeline')).toHaveTextContent(
      'Heute noch nichts erfasst.',
    );
  });

  it('a click in a gap of the day bar adds a quarter-hour-aligned entry with an undo toast', async () => {
    const j = await job();
    draw();
    await screen.findByRole('button', { name: 'Website starten' });
    const bar = await screen.findByTestId('day-timeline');
    const track = within(bar).getByRole('img');
    // Bar spans 08–18 (600 min) over 600 px: clientX 100 = 09:40, rounded down to 09:30; the gap ends at "now" 10:00.
    track.getBoundingClientRect = () =>
      ({ left: 0, top: 0, right: 600, bottom: 20, width: 600, height: 20, x: 0, y: 0 }) as DOMRect;
    fireEvent.click(within(bar).getByTitle('Hier Zeit eintragen'), { clientX: 100 });
    await waitFor(async () => {
      const all = await sessionRepo.active().toArray();
      expect(all).toHaveLength(1);
      expect(all[0]).toMatchObject({ jobId: j.id, startTime: '09:30', endTime: '10:00' });
    });
    expect(useUiStore.getState().toasts.map((x) => x.message)).toContain(
      'Eingetragen: 09:30–10:00',
    );
  });
});
