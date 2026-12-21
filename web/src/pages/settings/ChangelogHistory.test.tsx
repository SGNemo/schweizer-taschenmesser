// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { MemoryRouter, useNavigate } from 'react-router';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { setNow } from '@/core/time/now';
import type { ChangelogData } from '@/core/changelog/types';
import { ChangelogHistory } from './ChangelogHistory';

const e = (en: string, de: string) => ({
  type: 'added' as const,
  area: 'calendar',
  breaking: false,
  highlight: false,
  de,
  en,
});
const data: ChangelogData = {
  areas: { calendar: { de: 'Kalender', en: 'Calendar' } },
  versions: [
    { version: 'unreleased', date: '', entries: [e('open note', 'offene Notiz')] },
    {
      version: '1.1.0',
      date: '2026-11-10',
      entries: [e('newer than running', 'neuer als laufend')],
    },
    { version: '1.0.0', date: '2026-10-07', entries: [e('running note', 'laufende Notiz')] },
    { version: '0.3.1', date: '2026-10-01', entries: [e('old note', 'alte Notiz')] },
  ],
};
const loads = vi.hoisted(() => ({ n: 0 }));
vi.mock('@/core/changelog/load', () => ({
  loadChangelog: async () => {
    loads.n++;
    return data;
  },
}));
/** The history stays closed (and unloaded) until the toggle is clicked. */
const show = () => userEvent.click(screen.getByTestId('changelog-history-toggle'));

describe('ChangelogHistory toggle', () => {
  it('loads nothing until the toggle is clicked', async () => {
    loads.n = 0;
    render(<ChangelogHistory version="1.0.0" />);
    const toggle = screen.getByTestId('changelog-history-toggle');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    await new Promise((r) => setTimeout(r, 50));
    expect(loads.n).toBe(0);
    expect(screen.queryByTestId('changelog-history')).toBeNull();
    await show();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    await waitFor(() => expect(screen.getByTestId('changelog-weeks')).toBeTruthy());
    expect(loads.n).toBe(1);
  });
});

describe('ChangelogHistory opened by address', () => {
  it('opens by itself when the address names the patch notes (update pop-up → all changes)', async () => {
    render(
      <MemoryRouter initialEntries={['/settings/updates#changelog-history']}>
        <ChangelogHistory version="1.0.0" />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('changelog-history-toggle').getAttribute('aria-expanded')).toBe(
      'true',
    );
    await waitFor(() => expect(screen.getByTestId('changelog-weeks')).toBeTruthy());
  });

  it('opens again on a second arrival by the link after it was closed', async () => {
    function Probe() {
      const navigate = useNavigate();
      return (
        <button type="button" onClick={() => void navigate('/settings/updates#changelog-history')}>
          link
        </button>
      );
    }
    render(
      <MemoryRouter initialEntries={['/settings/updates#changelog-history']}>
        <Probe />
        <ChangelogHistory version="1.0.0" />
      </MemoryRouter>,
    );
    const toggle = screen.getByTestId('changelog-history-toggle');
    await userEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    await userEvent.click(screen.getByRole('button', { name: 'link' }));
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
  });

  it('stays closed for another address', () => {
    render(
      <MemoryRouter initialEntries={['/settings/updates']}>
        <ChangelogHistory version="1.0.0" />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('changelog-history-toggle').getAttribute('aria-expanded')).toBe(
      'false',
    );
  });
});

describe('ChangelogHistory by calendar week', () => {
  it('shows the weeks newest first: the newest open, older ones one closed row each with a count', async () => {
    setNow(() => new Date(2026, 11, 16, 12).getTime());
    render(<ChangelogHistory version="1.0.0" />);
    await show();
    await waitFor(() => expect(screen.getByTestId('changelog-weeks')).toBeTruthy());
    const weeks = within(screen.getByTestId('changelog-weeks')).getAllByTestId(/^week-\d/);
    // Open notes carry no date yet: they count for today (week 51); released ones for their date.
    expect(weeks.map((w) => w.getAttribute('data-testid'))).toEqual([
      'week-2026-W51',
      'week-2026-W41',
      'week-2026-W40',
    ]);
    expect(weeks.map((w) => w.hasAttribute('open'))).toEqual([true, false, false]);
    expect(weeks[0]).toHaveTextContent('KW 51 · 14.–20. Dez.');
    expect(weeks[0]).toHaveTextContent('Diese Woche');
    expect(weeks[1]).toHaveTextContent('1 Änderung');
    expect(screen.queryByText(/neuer als laufend/)).toBeNull();
    setNow();
  });

  it('shows 5 relevant changes per week, 5 more per click, the minor ones folded by area', async () => {
    const week: ChangelogData = {
      areas: data.areas,
      versions: [
        {
          version: '1.0.0',
          date: '2026-10-07',
          entries: [
            ...'abcdefghijkl'.split('').map((x) => e(x, `neu ${x}`)),
            { ...e('fix', 'Korrektur'), type: 'fixed' as const },
            { ...e('fast', 'Schneller'), type: 'performance' as const },
          ],
        },
      ],
    };
    vi.resetModules();
    vi.doMock('@/core/changelog/load', () => ({ loadChangelog: async () => week }));
    const { ChangelogHistory: History } = await import('./ChangelogHistory');
    render(<History version="1.0.0" />);
    await show();
    await waitFor(() => expect(screen.getByTestId('changelog-weeks')).toBeTruthy());
    expect(within(screen.getByTestId('summary-top')).getAllByRole('listitem')).toHaveLength(5);
    expect(screen.getByTestId('changelog-history-toggle')).toHaveTextContent(
      'Änderungen ausblenden',
    );
    const minor = screen.getByTestId('week-minor');
    expect(minor).toHaveTextContent('2 kleinere Änderungen');
    expect(screen.queryByTestId('week-minor-area')).toBeNull(); // closed: not in the page yet
    await userEvent.click(minor.querySelector('summary')!);
    // One closed line per area with its count.
    expect(screen.getByTestId('week-minor-area')).toHaveTextContent('Kalender · 2 Änderungen');
    expect(screen.getByTestId('week-minor-area')).not.toHaveAttribute('open');
    // "More" pages in steps of 5: 12 relevant → 5, 10, 12.
    await userEvent.click(screen.getByRole('button', { name: '5 weitere anzeigen' }));
    expect(within(screen.getByTestId('summary-top')).getAllByRole('listitem')).toHaveLength(10);
    await userEvent.click(screen.getByRole('button', { name: '2 weitere anzeigen' }));
    expect(within(screen.getByTestId('summary-top')).getAllByRole('listitem')).toHaveLength(12);
    vi.doUnmock('@/core/changelog/load');
  });

  it('shows 8 weeks at first, the earlier ones on request', async () => {
    const many: ChangelogData = {
      areas: data.areas,
      versions: Array.from({ length: 10 }, (_, i) => ({
        version: `1.0.${9 - i}`,
        date: `2026-${String(10 - Math.floor(i / 4)).padStart(2, '0')}-${String(28 - (i % 4) * 7).padStart(2, '0')}`,
        entries: [e(`note ${i}`, `Notiz ${i}`)],
      })),
    };
    vi.resetModules();
    vi.doMock('@/core/changelog/load', () => ({ loadChangelog: async () => many }));
    const { ChangelogHistory: History } = await import('./ChangelogHistory');
    render(<History version="1.0.9" />);
    await show();
    await waitFor(() => expect(screen.getByTestId('changelog-weeks')).toBeTruthy());
    const box = screen.getByTestId('changelog-weeks');
    expect(within(box).getAllByTestId(/^week-\d/)).toHaveLength(8);
    await userEvent.click(screen.getByTestId('changelog-older-weeks'));
    expect(within(box).getAllByTestId(/^week-\d/)).toHaveLength(10);
    expect(screen.queryByTestId('changelog-older-weeks')).toBeNull();
    vi.doUnmock('@/core/changelog/load');
  });
});

describe('ChangelogHistory since the last update', () => {
  const sinceData: ChangelogData = {
    areas: data.areas,
    versions: [
      {
        version: 'unreleased',
        date: '',
        builds: [686, 685, 684, 683, 682],
        entries: [
          { ...e('three', 'drei'), build: 686 },
          { ...e('two', 'zwei'), build: 685 },
          { ...e('one', 'eins'), build: 682 },
        ],
      },
      data.versions[2]!,
    ],
  };
  async function renderSince() {
    vi.doMock('@/core/changelog/load', () => ({ loadChangelog: async () => sinceData }));
    vi.resetModules();
    const { db } = await import('@/core/db/db');
    // Build 683 ran before this one: the summary covers 684 … 686.
    await db.table('_meta').put({ key: 'changelog.builds', value: { current: 683 } });
    const { ChangelogHistory: History } = await import('./ChangelogHistory');
    render(<History version="1.0.0-dev.686+abc1234" />);
    await show();
    await waitFor(() => expect(screen.getByTestId('history-summary')).toBeTruthy());
  }

  it('shows one card with the range up to the installed build and only the notes of that range', async () => {
    await renderSince();
    const card = screen.getByTestId('history-summary');
    expect(within(card).getByTestId('summary-range')).toHaveTextContent('Build 684 bis 686');
    expect(within(card).getByTestId('summary-range')).toHaveTextContent('installiert');
    expect(within(card).getByText(/drei/)).toBeTruthy();
    expect(within(card).getByText(/zwei/)).toBeTruthy();
    expect(within(card).queryByText(/eins/)).toBeNull(); // build 682 is older than the last update
    // Below it every week, the older note included.
    expect(within(screen.getByTestId('changelog-weeks')).getByText(/eins/)).toBeTruthy();
    vi.doUnmock('@/core/changelog/load');
  });
});
