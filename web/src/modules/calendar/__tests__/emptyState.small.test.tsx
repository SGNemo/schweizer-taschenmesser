// @vitest-environment jsdom
/** QA 8 E6: the empty page says what the module is for and how to begin, in one sentence, with the one button. */
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { AgendaView } from '../components/AgendaView';

afterEach(cleanup);

describe('calendar empty page (E6)', () => {
  it('names the button that adds an event, and keeps it', () => {
    render(
      <MemoryRouter>
        <AgendaView
          items={[]}
          holidays={new Map()}
          onOpenItem={() => undefined}
          onAdd={() => undefined}
        />
      </MemoryRouter>,
    );
    const empty = screen.getByTestId('calendar-empty');
    expect(empty).toHaveTextContent('„Termin eintragen“');
    expect(within(empty).getByRole('button', { name: 'Termin eintragen' })).toBeVisible();
  });
});
