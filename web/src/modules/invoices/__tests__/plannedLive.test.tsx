// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { createCollectionRepo } from '@/core/db/repo';
import { addLink } from '@/core/entitylinks';
import { getManifest } from '@/core/modules/registry';
import { setNow } from '@/core/time/now';
import InvoicesPage from '../routes/InvoicesPage';
import { invoiceRepo } from '../repo';

/**
 * „Im Plan“ on the invoice page follows the planner while the page is open (planner hub S1, step 4). A late
 * invoice has no planned day („Frist vorbei“, R2); a noted reminder with a new deadline brings it back, and the
 * planner's run places it after the page has already rendered. The fact must appear then, without a reload
 * (the query is a native async function, docs/howto/gotchas.md „`liveQuery` needs an `async` function“).
 */
const assignments = createCollectionRepo(getManifest('planner')!, 'assignment');

beforeEach(async () => {
  for (const name of ['invoices_invoice', '_links', '_modules', 'planner_assignment'])
    await db.table(name).clear();
  await db.table('_modules').put({
    id: 'planner',
    enabled: true,
    dataPolicy: null,
    createdAt: 1,
    updatedAt: 1,
    deviceId: 'test',
    deletedAt: null,
    _f: {},
  });
  setNow(() => new Date(2026, 8, 29, 10, 0).getTime());
});
afterEach(() => {
  cleanup();
  setNow();
});

describe('„Im Plan“ on the invoice page', () => {
  it('appears when the planner places the invoice while the page is open', async () => {
    const i = await invoiceRepo.create({
      payee: 'Stadtwerke',
      amountMinor: 8430,
      dueDate: '2026-09-17',
      dunnedDueDate: '2026-11-20',
      dunningLevel: 1,
      dunnedAt: '2026-09-28',
      status: 'open',
    } as never);
    await addLink({
      from: { module: 'invoices', id: i.id },
      to: { module: 'mail', id: 'thr-dun-1' },
      rel: 'dunning',
      label: 'Zahlungserinnerung',
      on: '2026-09-28',
    });
    render(
      <MemoryRouter initialEntries={[`/invoices?open=${i.id}`]}>
        <InvoicesPage />
      </MemoryRouter>,
    );
    const facts = await screen.findByTestId('invoice-links');
    // Not placed yet: no „Im Plan“.
    expect(within(facts).queryByTestId('invoice-planned')).toBeNull();

    // The planner's run places it on today.
    const key = `invoices:${i.id}`;
    await assignments.create(
      { itemKey: key, k: 0, of: 1, date: '2026-09-29', minutes: 10, order: 0, reason: 'new' },
      { id: `${key}#0@2026-09-29` },
    );
    const planned = await within(await screen.findByTestId('invoice-links')).findByTestId(
      'invoice-planned',
    );
    expect(within(planned).getByRole('link')).toHaveAttribute(
      'href',
      `/planner?day=2026-09-29&item=${encodeURIComponent(key)}`,
    );
    expect(planned).toHaveTextContent('Im Plan · heute');
  });
});

describe('„Im Plan · Di“ in the list row (planner day room 4, L9)', () => {
  it('as words in the meta line, only while the invoice lies on a day; no link, no glyph', async () => {
    const onDay = await invoiceRepo.create({
      payee: 'Stadtwerke',
      amountMinor: 8430,
      dueDate: '2026-10-05',
      status: 'open',
    } as never);
    const waiting = await invoiceRepo.create({
      payee: 'Musikschule',
      amountMinor: 4500,
      dueDate: '2026-10-07',
      status: 'open',
    } as never);
    const key = `invoices:${onDay.id}`;
    await assignments.create(
      { itemKey: key, k: 0, of: 1, date: '2026-09-30', minutes: 10, order: 0, reason: 'new' },
      { id: `${key}#0` },
    );
    // „Noch ohne Tag“: a row without a date is no mark in the list.
    const other = `invoices:${waiting.id}`;
    await db.table('planner_item').put({
      id: other,
      source: { module: 'invoices', id: waiting.id },
      order: 0,
      createdAt: 1,
      updatedAt: 1,
      deviceId: 'test',
      deletedAt: null,
      _f: {},
    });
    render(
      <MemoryRouter initialEntries={['/invoices']}>
        <InvoicesPage />
      </MemoryRouter>,
    );
    const row = (await screen.findByText('Stadtwerke')).closest('li')!;
    await within(row).findByText(/Im Plan · Mi/);
    expect(within(row).queryByTestId('plan-mark')).toBeNull();
    const rowOther = screen.getByText('Musikschule').closest('li')!;
    expect(rowOther).not.toHaveTextContent('Im Plan');
  });
});
