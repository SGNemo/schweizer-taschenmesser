import { expect, test, type Locator, type Page } from '@playwright/test';
import type { Task } from './planner-hub-2.fixture';
import {
  Hand,
  INVOICES,
  SUBSCRIPTIONS,
  TODAY,
  appears,
  openNoDay,
  planner,
  plannerRows,
  plannerText,
  prepare,
  record,
  rows,
} from './planner-hub-2.fixture';

/**
 * Planner hub 2, B: invoices, deadlines, budget and mails seen in the planner and worked off.
 * Scene, bounds and the shared table: ./planner-hub-2.fixture.ts.
 *
 *   E2E_SEED=0 npx playwright test e2e/usecases/planner-hub-2-piles.spec.ts --trace off
 */

test.beforeEach(() => {
  test.setTimeout(240_000);
});
/** Four mails of people waiting for an answer (the demo mailbox: invented rows, no account). */
const MAILS = [
  { from: 'Anna Beispiel', subject: 'Treffen am Samstag?' },
  { from: 'Hausverwaltung Muster', subject: 'Nebenkosten 2025' },
  { from: 'Bernd Muster', subject: 'Fotos vom Ausflug' },
  { from: 'Verein Beispiel', subject: 'Helfer gesucht' },
];

const financeScene = {
  invoices_invoice: INVOICES.map((i) => ({ ...i, status: 'open' })),
  subscriptions_subscription: SUBSCRIPTIONS.map((s) => ({
    ...s,
    recurrence: { freq: 'monthly', interval: 1 },
    cancelNoticeDays: 7,
    active: true,
  })),
  finance_account: [{ id: 'acc', name: 'Girokonto', openingBalanceMinor: 100000, order: 0 }],
  finance_category: [{ id: 'cat-food', name: 'Lebensmittel', kind: 'expense' }],
  // 260 € spent on food this month, the limit is 200 €.
  finance_transaction: [
    {
      id: 'tx1',
      accountId: 'acc',
      categoryId: 'cat-food',
      kind: 'expense',
      amountMinor: 26000,
      date: '2026-11-20',
      payee: 'Supermarkt',
    },
  ],
  budgets_budget: [{ id: 'b1', categoryId: 'cat-food', monthlyLimitMinor: 20000 }],
  mail_thread: MAILS.map((m, i) => ({
    id: `demo|t${i}`,
    accountKey: 'demo',
    threadId: `t${i}`,
    sortKey: 1_796_000_000_000 + i,
    unread: true,
    inbox: true,
    demo: {
      from: { name: m.from, email: `person${i}@example.org` },
      subject: m.subject,
      snippet: 'Kannst du mir bitte kurz antworten?',
      messageCount: 1,
      hasAttachment: false,
      labelIds: ['INBOX'],
      personal: true,
    },
  })),
  // One cached message per thread (package 4c: the panel shows its text and answers it; the demo mailbox loads none).
  mail_body: MAILS.map((m, i) => ({
    id: `demo|m${i}`,
    accountKey: 'demo',
    messageId: `m${i}`,
    threadId: `t${i}`,
    sortKey: 1_796_000_000_000 + i,
    demo: {
      from: { name: m.from, email: `person${i}@example.org` },
      to: [{ email: 'test@example.org' }],
      subject: m.subject,
      date: 1_796_000_000_000 + i,
      text: 'Kannst du mir bitte kurz antworten?',
    },
  })),
};

/** A pile row („Finanzen checken“, „E-Mails durchgehen“, package 2) expanded by its title: no `touch`, no thing. */
async function expandPile(hand: Hand, page: Page, area: 'money' | 'mail') {
  const row = page.locator(`[data-row-key="planner:pile-${area}"]`).first();
  await expect(row).toBeVisible();
  await hand.tap(row.locator('button[data-row]').first(), `Aufklappen: ${area}`);
  const box = row.getByTestId('row-compartment');
  await expect(box).toBeVisible();
  return box;
}

/** A member line inside an open pile, by the words it shows. */
const memberLine = (pile: Locator, text: string) =>
  pile.locator('li').filter({ hasText: text }).first();

/** ▸ of a member line: its own panel one level deeper, inside the pile (package 2). */
async function expandMember(hand: Hand, pile: Locator, title: string) {
  const toggle = pile
    .getByRole('button', { name: new RegExp(`${escapeRe(title)}.*\\. Aufklappen$`) })
    .first();
  const id = await toggle.getAttribute('aria-controls');
  await hand.tap(toggle, `▸ ${title}`, title);
  const box = pile.locator(`[id="${id}"]`);
  await expect(box).toBeVisible();
  return box;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

test('B Finanzen und Mails abarbeiten', async ({ page, isMobile }, info) => {
  const name = 'B Finanzen und Mails abarbeiten';
  // Package 2 (FIGURES §6): the pile switches are set before `rowsBefore` is read – „Finanzen checken“ and (desktop)
  // „E-Mails durchgehen“ hold the ten things.
  await prepare(page, isMobile, {
    ...financeScene,
    _settings: [{ id: 'module.planner', pileMoney: true, pileMail: true }],
  });
  await planner(page);
  const before = await plannerRows(page);
  const hand = new Hand(page, isMobile);
  hand.start();
  const things = [
    ...INVOICES.map((i) => i.payee),
    ...SUBSCRIPTIONS.map((s) => s.name),
    'Budget',
    ...MAILS.map((m) => m.subject),
  ];
  let mails: number | string = 'nicht möglich';
  let replySwitches: number | string = 'nicht möglich';
  let replyEditor = false;
  let replyPath: string[] = [];
  const fromMail = async () =>
    (await rows<Task>(page, 'todos_task')).filter(
      (x) => !x.done && x.links?.some((l) => l.kind === 'mail'),
    );
  // 1–2 „Noch ohne Tag“, then the money pile: expanding a pile is no `touch` (it names no thing).
  await openNoDay(hand, page);
  const money = await expandPile(hand, page, 'money');
  // 3–5 one tap „Bezahlt“ on each invoice line (today, the whole sum – the line's own one-tap end).
  for (const inv of INVOICES) {
    const line = memberLine(money, inv.payee);
    await hand.tap(
      line.getByRole('button', { name: 'Bezahlt', exact: true }),
      'Bezahlt',
      inv.payee,
    );
    await expect
      .poll(
        async () =>
          (await rows<{ id: string; status: string }>(page, 'invoices_invoice')).find(
            (r) => r.id === inv.id,
          )?.status,
      )
      .toBe('paid');
  }
  // 6–10 the cancellations: ▸ opens the member's own step inside the pile.
  const [cancel, keep] = SUBSCRIPTIONS;
  const goes = await expandMember(hand, money, cancel!.name);
  await hand.tap(
    goes.getByRole('button', { name: 'Gekündigt am …', exact: true }),
    'Gekündigt am …',
    cancel!.name,
  );
  await hand.tap(
    goes.getByRole('button', { name: 'Vermerken', exact: true }),
    'Vermerken',
    cancel!.name,
  );
  await expect
    .poll(
      async () =>
        (await rows<{ id: string; cancelledOn?: string }>(page, 'subscriptions_subscription')).find(
          (r) => r.id === cancel!.id,
        )?.cancelledOn,
    )
    .toBe(TODAY);
  const stays = await expandMember(hand, money, keep!.name);
  await hand.tap(
    stays.getByRole('button', { name: 'Läuft weiter', exact: true }),
    'Läuft weiter',
    keep!.name,
  );
  await expect
    .poll(
      async () =>
        (
          await rows<{ id: string; keptDeadline?: string }>(page, 'subscriptions_subscription')
        ).find((r) => r.id === keep!.id)?.keptDeadline,
    )
    .toBeTruthy();
  // The budget: a read-only line in the pile, never a handle („Budget“ never counts).
  if (!isMobile) {
    // 11–13 the mail pile: its queue line's P15 opens mail's PlanAllDialog over the planner; its own button.
    const mailPile = await expandPile(hand, page, 'mail');
    await hand.tap(
      mailPile.getByRole('button', { name: /^In den Plan … \(\d+\)$/ }),
      'In den Plan … (4)',
    );
    const all = page.getByRole('dialog', { name: 'In den Plan' });
    await hand.tap(all.getByRole('button', { name: /^In den Plan \(\d+\)$/ }), 'In den Plan (4)');
    hand.touch(MAILS.map((m) => m.subject));
    await expect(all).toHaveCount(0);
    await expect.poll(async () => (await fromMail()).length).toBe(MAILS.length);
    // Answering one planned mail (4c, through the mail member's ▸ since package 2): its own hand, so the flow's figures
    // stay as they were; nothing is sent.
    const mark = hand.places.length;
    const reply = new Hand(page, isMobile);
    reply.start();
    const first = (await fromMail())[0]!;
    const open = await expandMember(reply, mailPile, first.title);
    const answer = open.getByRole('button', { name: 'Antworten', exact: true });
    if (await appears(answer, 2500)) {
      await reply.tap(answer, 'Antworten');
      replyEditor = await appears(page.getByRole('dialog', { name: 'Antworten' }).first());
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog', { name: 'Antworten' })).toHaveCount(0);
    }
    replySwitches = replyEditor ? reply.moduleSwitches : 'nicht möglich';
    replyPath = reply.path;
    // The member closes again (the reply's ▸ is no handle of the flow).
    await mailPile.getByRole('button', { name: `${first.title}. Zuklappen` }).click();
    hand.places = hand.places.slice(0, mark);
    // 14–17 the mail members: their tick.
    for (const todo of await fromMail()) {
      const subject = MAILS.find((m) => todo.title.includes(m.subject))!.subject;
      const tick = mailPile.getByRole('checkbox', { name: `Erledigt: ${todo.title}`, exact: true });
      await hand.tap(tick, `Erledigt: ${todo.title}`, subject);
      await expect.poll(async () => (await fromMail()).some((x) => x.id === todo.id)).toBe(false);
    }
    mails = (await fromMail()).length === 0 ? MAILS.length : 0;
  }
  await planner(page);
  const after = await plannerRows(page);
  const afterText = await plannerText(page);
  record(
    info,
    name,
    {
      rowsBefore: before.all,
      taps: hand.taps,
      perThing: hand.perThing,
      moduleSwitches: hand.moduleSwitches,
      doneInPlanner: hand.onlyInPlanner(things),
      rowsAfter: after.all,
      mails,
      replySwitches,
    },
    {
      reply: { editor: replyEditor, path: replyPath },
      before,
      after,
      places: hand.places,
      path: hand.path,
      where: Object.fromEntries([...hand.where].map(([k, v]) => [k, [...v]])),
      afterText,
    },
  );
});
