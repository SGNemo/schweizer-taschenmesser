// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import type { CalendarItem } from '@/core/modules/types';
import { createPageWidthStore, PageWidthContext } from '@/ui/pageWidth';
import { MonthView, WeekStrip } from '../components/Views';

/** A wide window (every width condition holds) with a primary pointer and maybe a touch screen besides it. */
function windowWith(primary: 'fine' | 'coarse', anyCoarse: boolean) {
  const holds = (part: string) => {
    if (part.includes('not (any-pointer: coarse)')) return !anyCoarse;
    if (part.includes('any-pointer: coarse')) return anyCoarse;
    if (part.includes('pointer: fine')) return primary === 'fine';
    if (part.includes('pointer: coarse')) return primary === 'coarse';
    return true;
  };
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.split(/\s+and\s+(?![^(]*\))/).every(holds),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

const items = [
  {
    source: 'calendar',
    id: 'e1',
    kind: 'event',
    title: 'Zahnarzt',
    date: '2026-11-16',
    time: '09:00',
  },
] as unknown as CalendarItem[];
const draw = () =>
  render(<MonthView date="2026-11-16" items={items} onPickDay={() => {}} onOpenItem={() => {}} />);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('calendar month view: lines or marks (H14)', () => {
  it('names entries as lines in a wide window with a mouse', () => {
    windowWith('fine', false);
    draw();
    expect(screen.getByRole('button', { name: /Zahnarzt/ })).toBeTruthy();
  });

  it('shows the phone marks on a touch screen (coarse pointer), whatever its width', () => {
    windowWith('coarse', true);
    draw();
    expect(screen.queryByRole('button', { name: /Zahnarzt/ })).toBeNull();
  });

  it('marks: one to three, from four on the number alone, never „+n“; the day names the count (QA 7 HD5)', () => {
    windowWith('coarse', true);
    const day = (n: number, date: string) =>
      Array.from({ length: n }, (_, i) => ({ ...items[0]!, id: `${date}-${i}`, date }));
    render(
      <MonthView
        date="2026-11-16"
        items={[...day(3, '2026-11-10'), ...day(5, '2026-11-12')]}
        onPickDay={() => {}}
        onOpenItem={() => {}}
      />,
    );
    const cells = screen.getAllByTestId('month-dots');
    const three = cells.find((c) => c.textContent === '')!;
    const five = cells.find((c) => c.textContent !== '')!;
    expect(three.children).toHaveLength(3);
    expect(five.textContent).toBe('5');
    expect(five.children).toHaveLength(1);
    expect(cells.some((c) => /\+/.test(c.textContent ?? ''))).toBe(false);
    expect(five.closest('td')?.querySelector('button')?.getAttribute('aria-label')).toMatch(/5/);
  });

  it('shows the phone marks on a touch desktop (mouse first, touch screen besides)', () => {
    windowWith('fine', true);
    draw();
    expect(screen.queryByRole('button', { name: /Zahnarzt/ })).toBeNull();
  });
});

/** A page container of `px` (below 40 rem = 640 px the phone layout applies, QA 8 K1). */
function page(px: number) {
  const store = createPageWidthStore();
  store.set(px);
  return ({ children }: { children: ReactNode }) => (
    <PageWidthContext.Provider value={store}>{children}</PageWidthContext.Provider>
  );
}

describe('calendar month on the phone (QA 8 K1)', () => {
  it('has no week-number column; the whole cell is the day button, named with count and holiday', () => {
    windowWith('coarse', true);
    const onPickDay = vi.fn();
    render(
      <MonthView
        date="2026-11-16"
        items={items}
        holidays={new Map([['2026-11-01', 'allSaints']])}
        onPickDay={onPickDay}
        onOpenItem={() => {}}
      />,
      { wrapper: page(380) },
    );
    expect(screen.queryByRole('columnheader', { name: 'KW' })).toBeNull();
    expect(screen.getAllByRole('columnheader')).toHaveLength(7);
    const cells = screen.getAllByTestId('month-day');
    expect(cells.length % 7).toBe(0);
    const dentist = cells.find((c) =>
      /16\. November, 1 Eintrag/.test(c.getAttribute('aria-label')!),
    )!;
    // No title text in the cell: the number and the marks only.
    expect(dentist.textContent).toBe('16');
    expect(
      cells
        .find((c) => /1\. November/.test(c.getAttribute('aria-label')!))!
        .getAttribute('aria-label'),
    ).toMatch(/Allerheiligen/);
    fireEvent.click(dentist);
    expect(onPickDay).toHaveBeenCalledWith('2026-11-16');
  });

  it('from four entries the count is CSS content, never text inside the day button (axe label-content-name-mismatch)', () => {
    windowWith('coarse', true);
    const five = Array.from({ length: 5 }, (_, i) => ({
      ...items[0]!,
      id: `five-${i}`,
      date: '2026-11-12',
    }));
    render(
      <MonthView date="2026-11-16" items={five} onPickDay={() => {}} onOpenItem={() => {}} />,
      { wrapper: page(380) },
    );
    const cell = screen
      .getAllByTestId('month-day')
      .find((c) => /12\. November, 5 Einträge/.test(c.getAttribute('aria-label')!))!;
    expect(cell.textContent).toBe('12');
    expect(cell.querySelector('[data-count]')?.getAttribute('data-count')).toBe('5');
  });

  it('the week strip: seven days, the chosen one pressed', () => {
    const onPickDay = vi.fn();
    const days = Array.from({ length: 7 }, (_, i) => `2026-11-${String(16 + i)}`);
    render(<WeekStrip days={days} date="2026-11-18" items={items} onPickDay={onPickDay} />);
    const buttons = screen.getAllByTestId('strip-day');
    expect(buttons).toHaveLength(7);
    expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual([
      'false',
      'false',
      'true',
      'false',
      'false',
      'false',
      'false',
    ]);
    expect(buttons[0]!.getAttribute('aria-label')).toMatch(/Montag, 16\. November, 1 Eintrag/);
    fireEvent.click(buttons[4]!);
    expect(onPickDay).toHaveBeenCalledWith('2026-11-20');
  });
});
