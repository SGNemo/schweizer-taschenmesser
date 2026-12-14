// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { createSeedContext } from '@/core/seed/context';
import { setNow } from '@/core/time/now';

vi.mock('@/core/mail/accounts', () => ({ listMailAccounts: async () => [] }));

import { threadRepo } from '../repo';
import seedModule from '../seed';
import InboxWidget from '../widgets/InboxWidget';

const wrap = (el: React.ReactNode) => render(<MemoryRouter>{el}</MemoryRouter>);

// The widget counts invoice mails of the last 30 days by `now()`; the clock stays on the seed day so
// the seeded mails do not age out of that window as the real date moves on.
const SEED_DAY = '2026-10-29';

async function seedDemo() {
  const rows = seedModule.seed(
    createSeedContext({ moduleId: 'mail', today: SEED_DAY, scale: 'medium' }),
  );
  await threadRepo.createMany(rows.thread!.map((r) => ({ id: r.id, data: r.data as never })));
}

beforeEach(async () => {
  setNow(() => new Date(2026, 9, 29, 10, 0).getTime());
  await db.table('mail_thread').clear();
});

afterEach(() => setNow());

describe('mail inbox widget', () => {
  it('empty state with a next step when there is no mail', async () => {
    wrap(<InboxWidget />);
    expect(await screen.findByRole('link', { name: 'E-Mail öffnen' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/mail/),
    );
  });

  it('counts unread threads, shows two subject lines and the invoices to add as a context line (from the seed)', async () => {
    await seedDemo();
    wrap(<InboxWidget />);
    expect(await screen.findByText(/^\d+ ungelesen$/)).toBeInTheDocument();
    expect(
      screen.getByText(/Stadtwerke Musterstadt: Ihre Rechnung für Oktober/),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    // „Kopf leer“ 3b: the old count got a verb – the invoices still to add, as context. The debit mail
    // (nothing to add) does not count; the invoice and the reminder without an open invoice do. No inner link:
    // the card's title leads to the mail (DESIGN-SPEC §4a).
    expect(await screen.findByText('2 Rechnungen zum Anlegen')).toBeInTheDocument();
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });
});
