// @vitest-environment jsdom
/**
 * The check-in dialog (gap review package 4): nothing stored before „Fertig“, the answer goes to `_meta` only, the tip
 * follows the answer, the medication question only with its switch. Invented data.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { getMeta } from '@/core/db/metaKv';
import { tPlanner } from '@/strings.planner';
import { CHECK_IN_KEY } from '../checkIn';
import { CheckInDialog, tipOf } from '../components/CheckIn';

const TODAY = '2026-11-09';

afterEach(async () => {
  await db.table('_meta').clear();
});

describe('CheckInDialog', () => {
  it('without the medication switch it asks only the energy; „Fertig“ stores and shows the tip', async () => {
    const onClose = vi.fn();
    render(<CheckInDialog day={TODAY} askMeds={false} onClose={onClose} />);
    expect(screen.queryByText(tPlanner.checkIn.meds)).toBeNull();
    fireEvent.click(screen.getByTestId('check-in-energy-low'));
    expect(await getMeta(CHECK_IN_KEY)).toBeUndefined();
    fireEvent.click(screen.getByTestId('check-in-save'));
    expect(await screen.findByTestId('check-in-tip')).toHaveTextContent(tPlanner.checkIn.tip.low);
    expect(await getMeta(CHECK_IN_KEY)).toEqual({ date: TODAY, energy: 'low' });
  });

  it('with the switch it asks the medication; „Noch nicht“ gives that tip first', async () => {
    render(<CheckInDialog day={TODAY} askMeds onClose={() => undefined} />);
    fireEvent.click(screen.getByTestId('check-in-meds-later'));
    fireEvent.click(screen.getByTestId('check-in-energy-high'));
    fireEvent.click(screen.getByTestId('check-in-save'));
    expect(await screen.findByTestId('check-in-tip')).toHaveTextContent(
      tPlanner.checkIn.tip.medsLater,
    );
    await waitFor(async () =>
      expect(await getMeta(CHECK_IN_KEY)).toEqual({ date: TODAY, energy: 'high', meds: 'later' }),
    );
  });

  it('„Fertig“ without an answer stores nothing and closes', async () => {
    const onClose = vi.fn();
    render(<CheckInDialog day={TODAY} askMeds onClose={onClose} />);
    fireEvent.click(screen.getByTestId('check-in-save'));
    expect(onClose).toHaveBeenCalled();
    expect(await getMeta(CHECK_IN_KEY)).toBeUndefined();
  });

  it('tipOf: one calm sentence per answer', () => {
    expect(tipOf({ energy: 'mid' })).toBe(tPlanner.checkIn.tip.mid);
    expect(tipOf({ meds: 'taken', energy: 'high' })).toBe(tPlanner.checkIn.tip.high);
    expect(tipOf({})).toBeUndefined();
  });
});
