// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { DayField, TimeField } from './DateTimeFields';

/** QA 8 F2: an empty required date or time says so in its own line on submit, not in the browser's bubble. */
describe('DayField and TimeField: required and empty', () => {
  function Demo({ day }: { day: string }) {
    return (
      <form>
        <DayField label="Datum" value={day} onChange={() => {}} required />
        <TimeField label="Beginn" value="" onChange={() => {}} required />
      </form>
    );
  }

  it('says "Bitte ausfüllen" at each empty field, focuses the first, and goes once a value comes', () => {
    const { rerender } = render(<Demo day="" />);
    const day = screen.getByLabelText('Datum') as HTMLInputElement;
    // `checkValidity` fires `invalid` on each invalid control, as a submit does.
    act(() => {
      expect(day.form?.checkValidity()).toBe(false);
    });
    expect(screen.getAllByRole('alert').map((a) => a.textContent)).toEqual([
      'Bitte ausfüllen',
      'Bitte ausfüllen',
    ]);
    expect(day).toHaveAttribute('aria-invalid', 'true');
    expect(day).toHaveFocus();
    rerender(<Demo day="2026-12-09" />);
    expect(day).not.toHaveAttribute('aria-invalid');
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });

  it('an emptied field that gets its value back on leaving shows no line', async () => {
    const user = userEvent.setup();
    render(
      <form>
        <DayField label="Datum" value="2026-12-09" onChange={() => {}} required />
        <button type="button">Weiter</button>
      </form>,
    );
    const day = screen.getByLabelText('Datum') as HTMLInputElement;
    await user.clear(day);
    act(() => {
      expect(day.form?.checkValidity()).toBe(false);
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Bitte ausfüllen');
    await user.click(screen.getByRole('button', { name: 'Weiter' }));
    expect(day.value).not.toBe('');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(day).not.toHaveAttribute('aria-invalid');
  });
});
