// @vitest-environment jsdom
/**
 * The daily check-in in today's room (gap review package 4): no line while the switch is off; switched on, one offer
 * line; „Wenig“ leaves the low-energy line with the share; „Heute nicht“ ends it for today; a later day never asks.
 * Monday 2026-11-09, invented data.
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { getMeta } from '@/core/db/metaKv';
import { setSettings } from '@/core/settings/settings';
import { setNow } from '@/core/time/now';
import { tPlanner } from '@/strings.planner';
import { CHECK_IN_KEY } from '../checkIn';
import { rememberRoom } from '../room';
import PlannerPage from '../routes/PlannerPage';
import { PLANNER_SCOPE } from '../settings';

const NOW = new Date(2026, 10, 9, 8, 0).getTime();
const TODAY = '2026-11-09';
const draw = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <PlannerPage />
    </MemoryRouter>,
  );

beforeEach(async () => {
  setNow(() => NOW);
  rememberRoom(TODAY, '');
  for (const t of db.tables) await t.clear();
});
afterEach(() => setNow());

describe('check-in in the room', () => {
  it('asks nothing while the switch is off (the default)', async () => {
    draw(`/planner?day=${TODAY}`);
    await screen.findByTestId(`day-${TODAY}`);
    expect(screen.queryByTestId('check-in-offer')).toBeNull();
  });

  it('switched on: one offer line; „Wenig“ stores today’s answer and leaves the low-energy line', async () => {
    await setSettings(PLANNER_SCOPE, { checkIn: true });
    draw(`/planner?day=${TODAY}`);
    const offer = await screen.findByTestId('check-in-offer');
    expect(offer).toHaveTextContent(tPlanner.checkIn.offerNoMeds);
    fireEvent.click(within(offer).getByRole('button', { name: tPlanner.checkIn.open }));
    fireEvent.click(await screen.findByTestId('check-in-energy-low'));
    fireEvent.click(screen.getByTestId('check-in-save'));
    expect(await screen.findByTestId('check-in-tip')).toHaveTextContent(tPlanner.checkIn.tip.low);
    fireEvent.click(screen.getByRole('button', { name: tPlanner.checkIn.close }));
    expect(await screen.findByTestId('check-in-low')).toHaveTextContent(
      tPlanner.checkIn.lowLine(60),
    );
    expect(screen.queryByTestId('check-in-offer')).toBeNull();
    expect(await getMeta(CHECK_IN_KEY)).toEqual({ date: TODAY, energy: 'low' });
  });

  it('„Heute nicht“ ends the line for today and stores no answer', async () => {
    await setSettings(PLANNER_SCOPE, { checkIn: true, checkInMeds: true });
    draw(`/planner?day=${TODAY}`);
    const offer = await screen.findByTestId('check-in-offer');
    expect(offer).toHaveTextContent(tPlanner.checkIn.offer);
    fireEvent.click(within(offer).getByRole('button', { name: tPlanner.checkIn.notToday }));
    await waitFor(() => expect(screen.queryByTestId('check-in-offer')).toBeNull());
    expect(await getMeta(CHECK_IN_KEY)).toEqual({ date: TODAY, skipped: true });
  });

  it('„Noch nicht“ for the medication leaves one quiet line until „Genommen“', async () => {
    await setSettings(PLANNER_SCOPE, { checkIn: true, checkInMeds: true });
    await db.table('_meta').put({ key: CHECK_IN_KEY, value: { date: TODAY, meds: 'later' } });
    draw(`/planner?day=${TODAY}`);
    const line = await screen.findByTestId('check-in-meds-open');
    fireEvent.click(within(line).getByRole('button', { name: tPlanner.checkIn.medsTaken }));
    await waitFor(() => expect(screen.queryByTestId('check-in-meds-open')).toBeNull());
    expect(await getMeta(CHECK_IN_KEY)).toEqual({ date: TODAY, meds: 'taken' });
  });

  it('a later day never asks', async () => {
    await setSettings(PLANNER_SCOPE, { checkIn: true });
    draw('/planner?day=2026-11-10');
    await screen.findByTestId('day-2026-11-10');
    expect(screen.queryByTestId('check-in-offer')).toBeNull();
  });
});
