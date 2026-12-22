// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setNow } from '@/core/time/now';
import PlannerPage from '../routes/PlannerPage';

const bandDrawn = vi.hoisted(() => vi.fn());
vi.mock('../components/WeekBand', () => ({
  WeekBand: () => {
    bandDrawn();
    return <div data-testid="band" />;
  },
}));

beforeEach(() => setNow(() => new Date(2026, 10, 10, 10, 0).getTime()));
afterEach(() => setNow());

it('draws the field for a typed letter, not the page', async () => {
  render(
    <MemoryRouter initialEntries={['/planner?week=2026-11-10']}>
      <PlannerPage />
    </MemoryRouter>,
  );
  await screen.findByTestId('band');
  const field = screen.getByRole<HTMLInputElement>('textbox');
  // The first letter draws the page once: „Eintragen“ becomes the one filled button.
  fireEvent.change(field, { target: { value: 'S' } });
  // What the page still reads by itself settles first.
  let before = -1;
  await vi.waitFor(() => {
    const drawn = bandDrawn.mock.calls.length;
    const quiet = drawn === before;
    before = drawn;
    expect(quiet).toBe(true);
  });
  for (const value of ['St', 'Ste', 'Steu', 'Steue', 'Steuer'])
    fireEvent.change(field, { target: { value } });
  expect(field.value).toBe('Steuer');
  expect(bandDrawn.mock.calls.length).toBe(before);
});
