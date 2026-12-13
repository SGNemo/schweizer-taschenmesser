// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { nthChoices, RecurrenceEditor } from './RecurrenceEditor';
import type { Recurrence } from './types';

const monthly: Recurrence = { freq: 'monthly', interval: 1 };
const noop = () => {};

describe('RecurrenceEditor parts (0b-8 G8: interval and end behind "Mehr Felder")', () => {
  it('all (default, calendar and ToDos): frequency, interval and end in one place', () => {
    render(<RecurrenceEditor value={monthly} onChange={noop} startDate="2026-09-15" />);
    expect(screen.getByLabelText('Wiederholung')).toBeTruthy();
    expect(screen.getByLabelText(/^Alle/)).toBeTruthy();
    expect(screen.getByLabelText('Ende')).toBeTruthy();
  });

  it('basic: only how often (the day of the month stays with it)', () => {
    render(
      <RecurrenceEditor
        value={{ ...monthly, byMonthDay: 3 }}
        onChange={noop}
        startDate="2026-09-15"
        followStartDay
        parts="basic"
      />,
    );
    expect(screen.getByLabelText('Wiederholung')).toBeTruthy();
    expect(screen.getByLabelText('Tag des Monats')).toBeTruthy();
    expect(screen.queryByLabelText(/^Alle/)).toBeNull();
    expect(screen.queryByLabelText('Ende')).toBeNull();
  });

  it('more: the interval and the end, without the frequency', () => {
    render(
      <RecurrenceEditor value={monthly} onChange={noop} startDate="2026-09-15" parts="more" />,
    );
    expect(screen.queryByLabelText('Wiederholung')).toBeNull();
    expect(screen.getByLabelText(/^Alle/)).toBeTruthy();
    expect(screen.getByLabelText('Ende')).toBeTruthy();
  });

  it('the end date is a day field that starts at the start date', () => {
    render(
      <RecurrenceEditor
        value={{ ...monthly, until: '2026-09-01' }}
        onChange={noop}
        startDate="2026-09-15"
      />,
    );
    const end = screen.getByLabelText('Enddatum') as HTMLInputElement;
    expect(end.type).toBe('text');
    expect(end.validity.valid).toBe(false);
  });
});

describe('RecurrenceEditor: n-th weekday (calendar)', () => {
  const options = (label: string) =>
    [...(screen.getByLabelText(label) as HTMLSelectElement).options].map((o) => o.text);

  it('the start date offers its position and, in the last week, "last"', () => {
    expect(nthChoices('2026-12-08')).toEqual([{ pos: 2, days: [2] }]);
    expect(nthChoices('2026-12-25')).toEqual([
      { pos: 4, days: [5] },
      { pos: -1, days: [5] },
    ]);
    expect(nthChoices('2026-12-29')).toEqual([{ pos: -1, days: [2] }]); // no "5th"
  });

  it('monthly: picking "Letzter Freitag" stores weekday and position instead of the month day', () => {
    const onChange = vi.fn();
    render(
      <RecurrenceEditor
        value={{ ...monthly, byMonthDay: 25 }}
        onChange={onChange}
        startDate="2026-12-25"
        nthWeekday
      />,
    );
    expect(options('Tag des Monats')).toEqual(
      expect.arrayContaining(['25.', 'Letzter Tag', '4. Freitag', 'Letzter Freitag']),
    );
    const last = [...(screen.getByLabelText('Tag des Monats') as HTMLSelectElement).options].find(
      (o) => o.text === 'Letzter Freitag',
    )!;
    fireEvent.change(screen.getByLabelText('Tag des Monats'), { target: { value: last.value } });
    expect(onChange).toHaveBeenLastCalledWith({
      ...monthly,
      byMonthDay: undefined,
      byWeekday: [5],
      bySetPos: -1,
    });
  });

  it('without the switch no weekday choice is offered (other modules)', () => {
    render(
      <RecurrenceEditor
        value={{ ...monthly, byMonthDay: 25 }}
        onChange={noop}
        startDate="2026-12-25"
      />,
    );
    expect(options('Tag des Monats')).not.toContain('Letzter Freitag');
  });

  it('a moved start takes its weekday along; "last" stays while it fits', () => {
    const onChange = vi.fn();
    const value: Recurrence = { ...monthly, byWeekday: [5], bySetPos: -1 };
    const { rerender } = render(
      <RecurrenceEditor value={value} onChange={onChange} startDate="2026-12-25" nthWeekday />,
    );
    rerender(
      <RecurrenceEditor value={value} onChange={onChange} startDate="2027-01-26" nthWeekday />,
    );
    expect(onChange).toHaveBeenLastCalledWith({ ...monthly, byWeekday: [2], bySetPos: -1 });
    rerender(
      <RecurrenceEditor value={value} onChange={onChange} startDate="2027-01-12" nthWeekday />,
    );
    expect(onChange).toHaveBeenLastCalledWith({ ...monthly, byWeekday: [2], bySetPos: 2 });
  });

  it('yearly: the date or the n-th weekday in the start month', () => {
    const onChange = vi.fn();
    render(
      <RecurrenceEditor
        value={{ freq: 'yearly', interval: 1 }}
        onChange={onChange}
        startDate="2026-11-26"
        nthWeekday
      />,
    );
    expect(options('Wiederholt am')).toEqual([
      '26. November',
      '4. Donnerstag im November',
      'Letzter Donnerstag im November',
    ]);
    const select = screen.getByLabelText('Wiederholt am') as HTMLSelectElement;
    fireEvent.change(select, { target: { value: select.options[1]!.value } });
    expect(onChange).toHaveBeenLastCalledWith({
      freq: 'yearly',
      interval: 1,
      byWeekday: [4],
      bySetPos: 4,
      monthOfYear: 11,
    });
  });
});
