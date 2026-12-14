// @vitest-environment jsdom
/** QA 8 E6: the empty page says what the module is for and how to begin, in one sentence, with the one button. */
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import PeoplePage from '../routes/PeoplePage';

beforeEach(async () => {
  for (const t of ['people_person', 'people_gift']) await db.table(t).clear();
});
afterEach(cleanup);

const oneSentence = (text: string) => {
  expect(text.length).toBeGreaterThan(40);
  expect(text.match(/[.!?](\s|$)/g)?.length ?? 0).toBeLessThanOrEqual(1);
};

describe('people empty page (E6)', () => {
  it('says what the page is for and how to begin, with one button', async () => {
    render(
      <MemoryRouter>
        <PeoplePage />
      </MemoryRouter>,
    );
    const empty = await screen.findByTestId('people-empty');
    expect(empty).toHaveTextContent(/Geburtstage und Geschenkideen/);
    oneSentence(empty.textContent!.replace('Erste Person eintragen', ''));
    expect(within(empty).getAllByRole('button')).toHaveLength(1);
  });
});
