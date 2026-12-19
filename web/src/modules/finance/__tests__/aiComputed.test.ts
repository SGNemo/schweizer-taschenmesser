/** The assistant's view `finance.balance` keeps to a chat's visible set (`ctx.visible`); without one it is unchanged. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clearAll, seed, TODAY, useFixedClock } from '@/core/ai/testing';
import { enableModule } from '@/core/modules/activation';
import { getManifest } from '@/core/modules/registry';
import { setNow } from '@/core/time/now';
import { z } from 'zod';
import { createRepo } from '@/core/db/repo';
import { tableName } from '@/core/db/schema';
import compute from '../aiComputed';

// A budgets goal with money on the account (a reserve), written to its table without importing the module.
const goalRepo = createRepo(tableName('budgets', 'goal'), z.looseObject({ name: z.string() }));
const depositRepo = createRepo(
  tableName('budgets', 'deposit'),
  z.looseObject({ goalId: z.string() }),
);

beforeEach(async () => {
  useFixedClock();
  await clearAll();
  await seed();
  for (const id of ['finance', 'subscriptions', 'invoices', 'budgets'])
    await enableModule(getManifest(id)!);
  await goalRepo.create(
    { name: 'Urlaubskasse', targetMinor: 200000, accountId: 'acc-main' },
    { id: 'goal-1' },
  );
  await depositRepo.create({ goalId: 'goal-1', amountMinor: 77700, date: '2026-09-02' });
});
afterEach(() => setNow());

describe('finance aiComputed balance', () => {
  it('without visible: the balance and "Noch frei" with every input, as with all sources visible', async () => {
    const full = await compute('balance', { today: TODAY });
    expect(full!.lines.length).toBeGreaterThan(1);
    const all = await compute('balance', {
      today: TODAY,
      visible: ['finance', 'subscriptions', 'invoices', 'budgets'],
    });
    expect(all).toEqual(full);
  });

  it('visible finance only: no "Noch frei" lines, which would rest on hidden charges, invoices and reserves', async () => {
    const full = await compute('balance', { today: TODAY });
    const own = await compute('balance', { today: TODAY, visible: ['finance'] });
    expect(own).toEqual({ title: full!.title, lines: [full!.lines[0]] });
    // One hidden source is enough to drop them.
    const most = await compute('balance', {
      today: TODAY,
      visible: ['finance', 'subscriptions', 'invoices'],
    });
    expect(most!.lines).toHaveLength(1);
  });
});
