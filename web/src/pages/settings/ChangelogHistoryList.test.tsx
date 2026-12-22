// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { ChangelogData } from '@/core/changelog/types';
import { loadSeen } from '@/core/changelog/seen';
import { db } from '@/core/db/db';
import { t } from '@/strings';
import { ChangelogHistory } from './ChangelogHistory';

const c = t.about.changes;

const entry = (en: string, area = 'calendar') => ({
  type: 'added' as const,
  area,
  breaking: false,
  highlight: false,
  de: `de ${en}`,
  en,
});
const data: ChangelogData = {
  areas: { calendar: { de: 'Kalender', en: 'Calendar' } },
  versions: [
    { version: 'unreleased', date: '', entries: [entry('open note')] },
    { version: '1.1.0', date: '2026-11-10', entries: [entry('newer than running')] },
    { version: '1.0.0', date: '2026-10-07', entries: [entry('running note')] },
    { version: '0.3.1', date: '2026-10-01', entries: [entry('old note')] },
  ],
};
const gate = vi.hoisted(() => ({ wait: undefined as Promise<void> | undefined, loads: 0 }));
vi.mock('@/core/changelog/load', () => ({
  loadChangelog: async () => {
    gate.loads++;
    await gate.wait;
    return data;
  },
}));

// The startup token: the running version has unread notes.
vi.mock('virtual:changelog-token', () => ({
  default: { unreleased: 'unreleased:test', versions: [] },
}));

/** The notes stay closed (and unloaded) until the toggle is clicked. */
const show = () => userEvent.click(screen.getByTestId('changelog-history-toggle'));

describe('ChangelogHistory', () => {
  it('shows the running version and older ones by week, open notes included, newer versions hidden', async () => {
    const { unmount } = render(<ChangelogHistory version="1.0.0" />);
    await show();
    await waitFor(() => expect(screen.getByTestId('changelog-weeks')).toBeTruthy());
    const box = screen.getByTestId('changelog-weeks');
    expect(screen.getByTestId('changelog-history-toggle')).toHaveTextContent(c.hide);
    // A closed week is one row: its notes enter the page only once it is opened.
    expect(box.textContent).not.toContain('de running note');
    for (const row of within(box)
      .getAllByTestId(/^week-\d/)
      .slice(1))
      await userEvent.click(row.querySelector('summary')!);
    expect(box.textContent).toContain('de running note');
    expect(box.textContent).toContain('de open note');
    expect(box.textContent).toContain('de old note');
    expect(screen.queryByText(/newer than running/)).toBeNull();
    expect(within(box).getAllByTestId(/^week-\d/)).toHaveLength(3);
    unmount(); // leaving marks the notes seen: let that land before the next test starts clean
    await waitFor(async () => expect((await loadSeen()).length).toBeGreaterThan(0));
  });
  it('marks the newest week new until you leave the list, and remembers it', async () => {
    await db.table('_meta').delete('changelog.seen');
    const { unmount: closed } = render(<ChangelogHistory version="1.0.0" />);
    // Closed list: the quiet "Neu" sits next to the toggle (from the token, without loading the changelog).
    await waitFor(() => expect(screen.getByTestId('changelog-history-new')).toBeTruthy());
    closed();
    const { unmount } = render(<ChangelogHistory version="1.0.0" />);
    await show();
    await waitFor(() => expect(screen.getByTestId('changelog-new')).toBeTruthy());
    // The open notes are the newest; the mark sits on their week.
    const first = within(screen.getByTestId('changelog-weeks')).getAllByTestId(/^week-\d/)[0]!;
    expect(first.contains(screen.getByTestId('changelog-new'))).toBe(true);
    unmount();
    await waitFor(async () =>
      expect((await loadSeen()).some((x) => x.startsWith('unreleased:'))).toBe(true),
    );
    render(<ChangelogHistory version="1.0.0" />);
    await show();
    await waitFor(() => expect(screen.getByTestId('changelog-weeks')).toBeTruthy());
    expect(screen.queryByTestId('changelog-new')).toBeNull();
  });
  it('loads nothing until the toggle is clicked, then shows the notes', async () => {
    gate.loads = 0;
    const { unmount } = render(<ChangelogHistory version="1.0.0" />);
    const toggle = screen.getByTestId('changelog-history-toggle');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getAllByText(c.hint).length).toBeGreaterThan(0); // the "new" switch is there without opening
    await new Promise((r) => setTimeout(r, 50));
    expect(gate.loads).toBe(0);
    expect(screen.queryByTestId('changelog-weeks')).toBeNull();
    await db.table('_meta').delete('changelog.seen');
    unmount(); // never shown: nothing counts as seen
    await new Promise((r) => setTimeout(r, 50));
    expect(await loadSeen()).toEqual([]);
    render(<ChangelogHistory version="1.0.0" />);
    await show();
    expect(screen.getByTestId('changelog-history-toggle').getAttribute('aria-expanded')).toBe(
      'true',
    );
    await waitFor(() => expect(screen.getByTestId('changelog-weeks')).toBeTruthy());
    expect(gate.loads).toBe(1);
  });
});

describe('ChangelogHistory teardown', () => {
  it('does not update state after it was unmounted (a late result must not reach a torn-down DOM)', async () => {
    const errors: unknown[] = [];
    const onRejection = (e: unknown) => errors.push(e);
    process.on('unhandledRejection', onRejection);
    let release!: () => void;
    gate.wait = new Promise<void>((r) => (release = r));
    const { unmount } = render(<ChangelogHistory version="1.0.0" />);
    await show();
    unmount(); // the data load is still in flight
    // The environment is torn down at the end of a test file: `window` is gone when the result arrives.
    vi.stubGlobal('window', undefined);
    release();
    // Only the promise callbacks run in this window-less span (React's own scheduler tasks come later).
    for (let i = 0; i < 20; i++) await Promise.resolve();
    vi.unstubAllGlobals();
    await new Promise((r) => setTimeout(r, 100));
    gate.wait = undefined;
    process.off('unhandledRejection', onRejection);
    expect(errors).toEqual([]);
  });
});
