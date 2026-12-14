import { setSettings } from '@/core/settings/settings';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { collectCalendarItems, collectNotifications } from '@/core/modules/contributions';
import { toEpoch } from '@/core/time/dates';
import { runMigrations } from '@/core/modules/migrate';
import manifest from '../manifest';
import { missedDeadline } from '../logic';
import { listSubscriptionCharges, subscriptionTotals } from '../public';
import { subscriptionRepo } from '../repo';
import { subscriptionSchema } from '../schema';

const sub = (over: Record<string, unknown> = {}) =>
  subscriptionSchema.parse({
    name: 'Streaming',
    amountMinor: 1299,
    startDate: '2026-01-15',
    recurrence: { freq: 'monthly' },
    ...over,
  });

beforeEach(async () => {
  await db.table('subscriptions_subscription').clear();
  await db.table('_settings').clear();
});

describe('subscriptions module', () => {
  it('requires a recurrence and a positive amount', () => {
    expect(
      subscriptionSchema.safeParse({ name: 'x', amountMinor: 100, startDate: '2026-01-01' })
        .success,
    ).toBe(false);
    expect(
      subscriptionSchema.safeParse({
        name: 'x',
        amountMinor: 0,
        startDate: '2026-01-01',
        recurrence: { freq: 'monthly' },
      }).success,
    ).toBe(false);
    expect(sub().active).toBe(true);
  });

  it('public API: charges in a range and totals ignore paused and deleted subscriptions', async () => {
    await subscriptionRepo.create(sub({ name: 'A', amountMinor: 1000 }));
    await subscriptionRepo.create(
      sub({
        name: 'B',
        amountMinor: 2400,
        recurrence: { freq: 'yearly' },
        startDate: '2026-10-20',
      }),
    );
    await subscriptionRepo.create(sub({ name: 'Paused', active: false }));
    const gone = await subscriptionRepo.create(sub({ name: 'Gone' }));
    await subscriptionRepo.remove(gone.id);

    const charges = await listSubscriptionCharges('2026-10-01', '2026-10-31');
    expect(charges.map((c) => [c.name, c.date, c.amountMinor])).toEqual([
      ['A', '2026-10-15', 1000],
      ['B', '2026-10-20', 2400],
    ]);
    expect(await subscriptionTotals()).toEqual({ monthly: 1000 + 200, yearly: 12000 + 2400 });
  });

  it('lists no charge within a trial, up to and including its last day', async () => {
    // Charges on the 15th; the trial runs to 15 Oct (its last free day), so the first charge is on 15 Nov.
    await subscriptionRepo.create(sub({ name: 'Trial', trialEndsOn: '2026-10-15' }));
    await subscriptionRepo.create(sub({ name: 'Short', trialEndsOn: '2026-10-14' }));
    const charges = await listSubscriptionCharges('2026-10-01', '2026-11-30');
    expect(charges.map((c) => [c.name, c.date])).toEqual([
      ['Short', '2026-10-15'],
      ['Short', '2026-11-15'],
      ['Trial', '2026-11-15'],
    ]);
  });

  it('puts charges and cancellation deadlines on the calendar', async () => {
    await subscriptionRepo.create(sub({ cancelNoticeDays: 10 }));
    const items = await collectCalendarItems({ from: '2026-10-01', to: '2026-10-31' }, [manifest]);
    expect(items.map((i) => [i.kind, i.date])).toEqual([
      ['cancel', '2026-10-05'], // charge on 15 Oct − 10 days
      ['subscription', '2026-10-15'],
    ]);
    expect(items[0]!.title).toBe('Kündigungsfrist: Streaming');
  });

  it('notifies three days before the cancellation deadline at 09:00', async () => {
    await subscriptionRepo.create(sub({ cancelNoticeDays: 10 })); // deadline 5 Oct → reminder 2 Oct
    const at = toEpoch('2026-10-02', '09:00');
    const due = await collectNotifications({ from: at - 1000, to: at + 1000 }, [manifest]);
    expect(due).toHaveLength(1);
    expect(due[0]).toMatchObject({
      at,
      title: 'Kündigungsfrist endet: Streaming',
      url: '/subscriptions',
    });
    expect(await collectNotifications({ from: at + 1000, to: at + 3_600_000 }, [manifest])).toEqual(
      [],
    );
  });

  it('uses the reminder time from the settings', async () => {
    await setSettings('module.subscriptions', { remindTime: '18:30' });
    await subscriptionRepo.create(sub({ cancelNoticeDays: 10 }));
    const at = toEpoch('2026-10-02', '18:30');
    const due = await collectNotifications({ from: at - 1000, to: at + 1000 }, [manifest]);
    expect(due).toHaveLength(1);
  });

  it('a contract already cancelled "zum" a date gets no deadline reminders or calendar deadlines', async () => {
    await subscriptionRepo.create(
      sub({
        name: 'Fitnessstudio',
        recurrence: { freq: 'monthly', until: '2027-01-31' },
        cancelNoticeDays: 30,
      }),
    );
    expect(
      await collectNotifications(
        { from: toEpoch('2026-11-05', '00:00'), to: toEpoch('2027-01-31', '00:00') },
        [manifest],
      ),
    ).toEqual([]);
    const items = await collectCalendarItems({ from: '2026-11-05', to: '2027-01-31' }, [manifest]);
    expect(items.filter((i) => i.kind === 'cancel')).toEqual([]);
    expect(items.filter((i) => i.kind === 'subscription').map((i) => i.date)).toEqual([
      '2026-11-15',
      '2026-12-15',
      '2027-01-15',
    ]);
  });

  it('no notifications for subscriptions without a notice period', async () => {
    await subscriptionRepo.create(sub());
    expect(
      await collectNotifications(
        { from: toEpoch('2026-09-01', '00:00'), to: toEpoch('2026-12-31', '00:00') },
        [manifest],
      ),
    ).toEqual([]);
  });
});

describe('missed cancellation deadline (B08)', () => {
  const yearly = {
    recurrence: { freq: 'yearly' as const, interval: 1 },
    startDate: '2025-11-15',
    active: true,
  };

  it('is reported for a yearly contract once the deadline is behind but the charge is ahead', () => {
    // charge 2026-11-15, 60 days notice → deadline 2026-09-16, today is after it
    expect(missedDeadline({ ...yearly, cancelNoticeDays: 60 }, '2026-09-29')).toEqual({
      deadline: '2026-09-16',
      charge: '2026-11-15',
    });
  });

  it('is not reported while the deadline is still reachable, without notice, paused or cancelled', () => {
    expect(missedDeadline({ ...yearly, cancelNoticeDays: 30 }, '2026-09-29')).toBeUndefined();
    expect(missedDeadline({ ...yearly }, '2026-09-29')).toBeUndefined();
    expect(
      missedDeadline({ ...yearly, cancelNoticeDays: 60, active: false }, '2026-09-29'),
    ).toBeUndefined();
    expect(
      missedDeadline(
        {
          ...yearly,
          cancelNoticeDays: 60,
          recurrence: { ...yearly.recurrence, until: '2026-11-15' },
        },
        '2026-09-29',
      ),
    ).toBeUndefined();
  });

  it('monthly with a long notice period counts only for a week after the deadline', () => {
    const monthly = {
      recurrence: { freq: 'monthly' as const, interval: 1 },
      startDate: '2026-01-15',
      active: true,
      cancelNoticeDays: 40,
    };
    // charge 2026-10-15 has its deadline on 2026-09-05; charges are the 15th of every month
    expect(missedDeadline(monthly, '2026-09-08')).toEqual({
      deadline: '2026-09-05',
      charge: '2026-10-15',
    });
    expect(missedDeadline(monthly, '2026-09-13')).toBeUndefined(); // 8 days over: no nagging all month
    expect(missedDeadline(monthly, '2026-09-05')).toBeUndefined(); // the deadline day itself is still reachable
  });

  it('counts quarterly cycles', () => {
    expect(
      missedDeadline(
        {
          recurrence: { freq: 'monthly', interval: 3 },
          startDate: '2026-01-15',
          active: true,
          cancelNoticeDays: 30,
        },
        '2026-09-29',
      ),
    ).toEqual({ deadline: '2026-09-15', charge: '2026-10-15' });
  });
});

describe('subscriptions public API per currency', () => {
  it('lists charges and totals of the asked currency only (euro by default)', async () => {
    await subscriptionRepo.create(sub({ name: 'Euro', amountMinor: 1000 }));
    await subscriptionRepo.create(sub({ name: 'Peso', amountMinor: 20000, currency: 'MXN' }));
    const eur = await listSubscriptionCharges('2026-06-01', '2026-06-30');
    expect(eur.map((c) => [c.name, c.amountMinor, c.currency])).toEqual([['Euro', 1000, 'EUR']]);
    const mxn = await listSubscriptionCharges('2026-06-01', '2026-06-30', 'MXN');
    expect(mxn.map((c) => [c.name, c.amountMinor, c.currency])).toEqual([['Peso', 20000, 'MXN']]);
    expect((await subscriptionTotals('MXN')).yearly).toBe(240000);
    expect((await subscriptionTotals()).yearly).toBe(12000);
  });

  it('accepts a currency on the schema and rejects a malformed code', () => {
    expect(sub({ currency: 'MXN' }).currency).toBe('MXN');
    expect(subscriptionSchema.safeParse({ ...sub(), currency: 'mxn' }).success).toBe(false);
  });
});

describe('migration 5: notice in calendar months', () => {
  it('sets the month count for periods that were shown as whole months, nothing else', async () => {
    const ninety = await subscriptionRepo.create(sub({ cancelNoticeDays: 90 }));
    const forty = await subscriptionRepo.create(sub({ name: 'B', cancelNoticeDays: 45 }));
    const none = await subscriptionRepo.create(sub({ name: 'C' }));
    const set = await subscriptionRepo.create(
      sub({ name: 'D', cancelNoticeDays: 60, cancelNoticeMonths: 2 }),
    );
    await db.table('_meta').put({ key: 'moduleVersion.subscriptions', value: 4 });
    await runMigrations(manifest);
    expect((await subscriptionRepo.get(ninety.id))?.cancelNoticeMonths).toBe(3);
    expect((await subscriptionRepo.get(forty.id))?.cancelNoticeMonths).toBeUndefined();
    expect((await subscriptionRepo.get(none.id))?.cancelNoticeMonths).toBeUndefined();
    expect((await subscriptionRepo.get(set.id))?.cancelNoticeMonths).toBe(2);
  });
});
