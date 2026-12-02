import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setSettings } from '@/core/settings/settings';
import manifest from '../manifest';
import source, { planDetail } from '../plannable';
import { invoiceRepo } from '../repo';

const ctx = { today: '2026-11-09', until: '2026-11-22' };
const add = (over: Record<string, unknown> = {}) =>
  invoiceRepo.create({
    payee: 'Stadtwerke',
    amountMinor: 8990,
    dueDate: '2026-11-12',
    status: 'open',
    ...over,
  } as never);

beforeEach(async () => {
  await db.table('invoices_invoice').clear();
  await db.table('_settings').clear();
});

describe('invoices as a planner source', () => {
  it('the plan row carries the amount, after a part payment the open rest (QA 7 P22)', async () => {
    const whole = await add({ payee: 'Zahnarzt', amountMinor: 13250 });
    const part = await add({
      payee: 'Praxis',
      amountMinor: 13250,
      payments: [{ id: 'p1', date: '2026-11-01', amountMinor: 5000 }],
    });
    const items = await source.list(ctx);
    expect(items.find((i) => i.id === whole.id)?.detail).toMatch(/^132,50\s€$/);
    expect(items.find((i) => i.id === part.id)?.detail).toMatch(/^82,50\s€ offen von 132,50\s€$/);
  });

  it('lists open invoices due within the plan as „<Empfänger> bezahlen“, 10 Min, prio 2, hard due', async () => {
    const a = await add();
    const late = await add({ payee: 'Vermieter', dueDate: '2026-11-01' });
    await add({ payee: 'Bezahlt', status: 'paid', paidAt: '2026-11-02' });
    await add({ payee: 'Später', dueDate: '2026-12-20' });
    const items = await source.list(ctx);
    expect(items.map((i) => i.title).sort()).toEqual(['Stadtwerke bezahlen', 'Vermieter bezahlen']);
    expect(items.find((i) => i.id === a.id)).toMatchObject({
      kind: 'invoice',
      to: `/invoices?open=${a.id}`,
      durationMin: 10,
      priority: 2,
      due: { date: '2026-11-12', hard: true },
    });
    // Overdue stays in (a hard due in the past is placed late, never dropped).
    expect(items.find((i) => i.id === late.id)?.due).toEqual({ date: '2026-11-01', hard: true });
  });

  it('a paid invoice leaves the plan; nothing is written back (no date); a tick on a paid one does nothing', async () => {
    const a = await add();
    await invoiceRepo.update(a.id, { status: 'paid', paidAt: '2026-11-03' });
    expect(await source.list(ctx)).toEqual([]);
    // Planner day room 3 (L1): the tick pays as of today – only while open; a paid one stays as it is.
    await source.onDone!(a.id);
    expect((await invoiceRepo.get(a.id))?.paidAt).toBe('2026-11-03');
    expect(source.onAssign).toBeUndefined();
    expect(source.onEstimate).toBeUndefined();
  });

  it('„Im Plan zeigen“ off → no items; the manifest offers the contribution', async () => {
    await add();
    await setSettings('module.invoices', { showInPlan: false });
    expect(await source.list(ctx)).toEqual([]);
    expect(manifest.contributions?.plannable).toBeDefined();
    expect(manifest.settings?.defaults.showInPlan).toBe(true);
  });
});

describe('a noted payment reminder in the plan row („Kopf leer“ 3b, Nachlese)', () => {
  it('shows „Mahnung · <neuer Betrag> bis <Frist>“ as the detail from the line the reminder wrote; the title stays plain', async () => {
    expect(
      planDetail({
        dunningLevel: 1,
        dunnedAt: '2026-09-28',
        note: 'Kundennummer 4711\nMahnung vom 28.09.2026: 92,40 € bis 13.10.2026',
      }),
    ).toBe('Mahnung · 92,40 € bis 13.10.2026');
    expect(
      planDetail({ dunningLevel: 1, dunnedAt: '2026-09-28', note: 'Mahnung vom Nachbarn' }),
    ).toBe('Mahnung');
    expect(planDetail({ note: 'Mahnung vom 28.09.2026: 1 €' })).toBeUndefined();
    await add({ dunningLevel: 2, dunnedAt: '2026-11-01', note: 'Mahnung vom 01.11.2026: 95,00 €' });
    const [item] = await source.list(ctx);
    expect(item).toMatchObject({ title: 'Stadtwerke bezahlen', detail: 'Mahnung · 95,00 €' });
  });
});
