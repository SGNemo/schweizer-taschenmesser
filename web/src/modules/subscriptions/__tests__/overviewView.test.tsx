// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setHideValues } from '@/core/focus/hideValues';
import { OverviewView, RANKING_BARS, SharesCard, UpcomingStage } from '../components/OverviewView';
import { subscriptionSchema } from '../schema';

const DAY = '2026-11-15';
let n = 0;
const sub = (over: Record<string, unknown> = {}) => ({
  id: `s${++n}`,
  ...subscriptionSchema.parse({
    name: 'Streaming',
    amountMinor: 1200,
    startDate: '2026-01-20',
    recurrence: { freq: 'monthly' },
    ...over,
  }),
});

describe('subscriptions overview', () => {
  beforeEach(() => setHideValues(false));

  const subs = [
    sub({ name: 'Video', category: 'streaming', amountMinor: 1200 }),
    sub({ name: 'Film', category: 'streaming', amountMinor: 600, startDate: '2026-01-15' }),
    sub({ name: 'Musik', category: 'music', amountMinor: 1000 }),
    sub({ name: 'Alt', amountMinor: 999, active: false }),
    sub({ name: 'Dollar', amountMinor: 500, currency: 'USD' }),
  ];

  it('splits the month by kind and by subscription, names other currencies, never mixes them', async () => {
    render(<OverviewView subs={subs} day={DAY} onOpen={() => {}} />);
    const donut = screen.getByRole('figure', { name: 'Kosten pro Monat nach Art' });
    const table = within(donut).getByRole('table', { hidden: true });
    expect(within(table).getByText('Streaming')).toBeTruthy();
    expect(within(table).getByText('Musik')).toBeTruthy();
    expect(await within(table).findByText(/18,00/)).toBeTruthy();
    screen.getByText('1 Abo in einer anderen Währung ist nicht mitgerechnet.');

    fireEvent.click(screen.getByRole('button', { name: 'Abo' }));
    const byProvider = screen.getByRole('figure', { name: 'Kosten pro Monat nach Abo' });
    const rows = within(byProvider).getByRole('table', { hidden: true });
    expect(within(rows).getByText('Video')).toBeTruthy();
    expect(within(rows).getByText('Film')).toBeTruthy();
    expect(within(rows).queryByText('Alt')).toBeNull();
    expect(within(rows).queryByText('Dollar')).toBeNull();
  });

  it('the next 30 days are not in the overview any more: they are the list’s stage', () => {
    render(<OverviewView subs={subs} day={DAY} onOpen={() => {}} />);
    expect(screen.queryByTestId('subscriptions-upcoming')).toBeNull();
  });

  it('stage: one bar per charge day, the timeline for screen readers, the sum per currency', async () => {
    render(<UpcomingStage subs={subs} day={DAY} tidy={false} onOpen={() => {}} />);
    const stage = screen.getByTestId('subscriptions-upcoming');
    // Film today (15th), Video, Musik and Dollar on the 20th: two days, two bars; the paused one never.
    expect(stage.querySelectorAll('rect')).toHaveLength(2);
    expect(stage.querySelector('svg')?.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(within(stage).getAllByText('Heute').length).toBeGreaterThan(0);
    expect(within(stage).getByText(/Film/)).toBeTruthy();
    expect(within(stage).queryByText(/Alt/)).toBeNull();
    // The picture has no buttons: the list under it opens each subscription.
    expect(within(stage).queryAllByRole('button')).toHaveLength(0);
    await waitFor(() =>
      expect(within(stage).getByTestId('upcoming-sum').textContent).toMatch(/28,00\s€.*5,00\s\$/),
    );
  });

  it('„Bilder: Aufgeräumt“: the stage is the text timeline, a row opens its subscription', () => {
    const onOpen = vi.fn();
    render(<UpcomingStage subs={subs} day={DAY} tidy onOpen={onOpen} />);
    const stage = screen.getByTestId('subscriptions-upcoming');
    expect(stage.querySelector('svg rect')).toBeNull();
    expect(within(stage).getByText('Heute')).toBeTruthy();
    fireEvent.click(within(stage).getByRole('button', { name: /Film/ }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ name: 'Film' }));
  });

  it('masks every amount of the stage with „Werte ausblenden“, names and dates stay, bars at one height', async () => {
    await setHideValues(true);
    for (const tidy of [false, true]) {
      const view = render(<UpcomingStage subs={subs} day={DAY} tidy={tidy} onOpen={() => {}} />);
      const stage = screen.getByTestId('subscriptions-upcoming');
      await waitFor(() => expect(within(stage).getByText(/Film/)).toBeTruthy());
      expect(stage.textContent).not.toMatch(/\d,\d\d/);
      const heights = [...stage.querySelectorAll('rect')].map((r) => r.getAttribute('height'));
      expect(new Set(heights).size).toBeLessThanOrEqual(1);
      view.unmount();
    }
  });

  it('the donut beside the list splits by kind only, without the switch', () => {
    render(<SharesCard subs={subs} day={DAY} />);
    expect(screen.getByRole('figure', { name: 'Kosten pro Monat nach Art' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Abo' })).toBeNull();
  });

  it('ranks the year and folds the rest into one sentence', async () => {
    const many = Array.from({ length: RANKING_BARS + 2 }, (_, i) =>
      sub({ name: `Abo ${i + 1}`, amountMinor: 100 * (i + 1) }),
    );
    render(<OverviewView subs={many} day={DAY} onOpen={() => {}} />);
    const bars = screen.getByRole('figure', { name: 'Was kostet mich das im Jahr' });
    expect(within(bars).getAllByRole('row', { hidden: true })).toHaveLength(RANKING_BARS + 1);
    // The two cheapest: 1,00 € and 2,00 € a month = 36,00 € a year.
    await screen.findByText(/Dazu 2 weitere Abos: zusammen 36,00\s€/);
  });

  it('hides the sum of the folded rest with „Werte ausblenden“', async () => {
    await setHideValues(true);
    const many = Array.from({ length: RANKING_BARS + 2 }, (_, i) =>
      sub({ name: `Abo ${i + 1}`, amountMinor: 100 * (i + 1) }),
    );
    render(<OverviewView subs={many} day={DAY} onOpen={() => {}} />);
    const line = await screen.findByText((_, el) =>
      Boolean(el?.tagName === 'P' && el.textContent?.startsWith('Dazu 2 weitere Abos: zusammen')),
    );
    expect(line.textContent).toBe('Dazu 2 weitere Abos: zusammen ••••Ausgeblendet');
  });

  it('says so when nothing runs', () => {
    render(<OverviewView subs={[sub({ active: false })]} day={DAY} onOpen={() => {}} />);
    expect(screen.getAllByText('Gerade läuft kein Abo.').length).toBeGreaterThan(0);
  });

  it('the stage says so when nothing is charged in the next 30 days', () => {
    render(
      <UpcomingStage subs={[sub({ active: false })]} day={DAY} tidy={false} onOpen={() => {}} />,
    );
    screen.getByText('In den nächsten 30 Tagen wird nichts abgebucht.');
  });
});
