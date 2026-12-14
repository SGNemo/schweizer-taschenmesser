// @vitest-environment jsdom
/**
 * Package 5, payment suggestions (CONCEPT-INTAKE §4, rules docs/rules/payment-notifications.md): rule 4 – a note only
 * ever becomes a suggestion, never a booking; "Buchen" books like the card's capture and keeps nothing of the
 * notification; at most 50, 14 days; a suggestion an imported or typed booking covers disappears (§2, case 5);
 * switching off clears; no log carries a text, merchant or amount. Invented data only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { getMeta, setMeta } from '@/core/db/metaKv';
import type { PaymentNote, PaymentNotesService } from '@/core/platform/types';
import { setNow } from '@/core/time/now';
import { accountRepo, categoryRepo, transactionRepo } from '../repo';
import { bookSuggestion, dismissSuggestion, unbookSuggestion } from '../notes/book';
import {
  MAX_SUGGESTIONS,
  SUGGESTIONS_KEY,
  clearSuggestions,
  coveredBy,
  drain,
  keep,
  readSuggestions,
  restoreSuggestion,
  visible,
  type Suggestion,
} from '../notes/suggestions';
import { readNote } from '@/core/platform/tauri/paymentNotes';

const note = (o: Partial<PaymentNote> = {}): PaymentNote => ({
  app: 'wallet',
  amountMinor: 1290,
  currency: 'EUR',
  merchant: 'Bäckerei Beispiel',
  day: '2026-11-12',
  ...o,
});

function fakeService(queue: PaymentNote[]): PaymentNotesService & { taken: number } {
  const s = {
    supported: true,
    taken: 0,
    status: async () => ({ granted: true, apps: [] }),
    setApps: async () => {},
    openAccessSettings: async () => {},
    takePending: async () => {
      s.taken++;
      return queue.splice(0);
    },
    clearApp: async () => {},
    switchOff: async () => {},
  };
  return s;
}

const txs = () => transactionRepo.active().toArray();
const data = async () => ({
  accounts: await accountRepo.active().toArray(),
  categories: await categoryRepo.active().toArray(),
  txs: await txs(),
  currency: 'EUR',
});

beforeEach(async () => {
  setNow(() => new Date(2026, 10, 12, 10, 0).getTime());
  for (const c of ['account', 'category', 'transaction']) await db.table(`finance_${c}`).clear();
  await db.table('_meta').clear();
  await accountRepo.create({ name: 'Girokonto', openingBalanceMinor: 0, order: 0 });
});
afterEach(() => setNow());

describe('rule 4: never a booking', () => {
  it('drained notes are suggestions; no booking until "Buchen"', async () => {
    const service = fakeService([
      note(),
      note({ merchant: 'Buchladen Seitenweise', amountMinor: 1699, day: '2026-11-11' }),
    ]);
    await drain(service);
    expect(await txs()).toEqual([]);
    const list = await readSuggestions();
    expect(list.map((s) => s.merchant)).toEqual(['Bäckerei Beispiel', 'Buchladen Seitenweise']);
    // Drained once: a second drain takes nothing more and books nothing.
    await drain(service);
    expect(await readSuggestions()).toHaveLength(2);
    expect(await txs()).toEqual([]);
  });

  it('a request note (text someone else wrote) is only shown, never interpreted', async () => {
    await drain(fakeService([note({ merchant: '<b>Bitte sofort zahlen</b> 99,00 €' })]));
    expect(await txs()).toEqual([]);
    expect((await readSuggestions())[0]!.merchant).toBe('<b>Bitte sofort zahlen</b> 99,00 €');
  });

  it('a malformed plugin answer is dropped, never guessed', () => {
    expect(readNote(note())).toEqual(note());
    for (const bad of [
      { ...note(), amountMinor: 12.9 },
      { ...note(), amountMinor: -5 },
      { ...note(), day: '12.11.2026' },
      { ...note(), currency: 'euro' },
      { ...note(), merchant: '  ' },
      { ...note(), app: '' },
      null,
      'Bäckerei',
    ])
      expect(readNote(bad)).toBeUndefined();
  });
});

describe('"Buchen" and "Verwerfen"', () => {
  it("books like the card: the payment's day, payee = merchant, category from the merchant; nothing else of the note", async () => {
    const food = await categoryRepo.create({ name: 'Lebensmittel', kind: 'expense' });
    await drain(fakeService([note({ day: '2026-11-11', merchant: 'Bäckerei Beispiel' })]));
    const [s] = await readSuggestions();
    const booked = await bookSuggestion(s!, await data());
    expect(booked).toBeDefined();
    const [tx] = await txs();
    expect(tx).toMatchObject({
      kind: 'expense',
      amountMinor: 1290,
      date: '2026-11-11',
      payee: 'Bäckerei Beispiel',
    });
    // keyword table: "Bäckerei" → food (when such a category exists); never the source app
    expect(tx!.categoryId === undefined || tx!.categoryId === food.id).toBe(true);
    expect(JSON.stringify(tx)).not.toMatch(/wallet|Google|PayPal|maybeSame/);
    expect(await readSuggestions()).toEqual([]);
    // Undo: the booking goes, the suggestion comes back.
    expect(await unbookSuggestion(s!, booked!)).toBe(true);
    expect(await txs()).toEqual([]);
    expect((await readSuggestions()).map((x) => x.id)).toEqual([s!.id]);
  });

  it('"Verwerfen" removes it; undo puts it back at its place', async () => {
    await drain(fakeService([note(), note({ merchant: 'Kiosk Ecke', amountMinor: 250 })]));
    const [a, b] = await readSuggestions();
    const index = await dismissSuggestion(a!);
    expect((await readSuggestions()).map((x) => x.id)).toEqual([b!.id]);
    await restoreSuggestion(a!, index);
    expect((await readSuggestions()).map((x) => x.id)).toEqual([a!.id, b!.id]);
    expect(await txs()).toEqual([]);
  });
});

describe('limits: at most 50, 14 days', () => {
  it('keeps the newest 50', async () => {
    const many = Array.from({ length: 55 }, (_, i) => note({ amountMinor: i + 1 }));
    await drain(fakeService(many));
    const list = await readSuggestions();
    expect(list).toHaveLength(MAX_SUGGESTIONS);
    expect(list[0]!.amountMinor).toBe(6);
  });

  it('drops what is older than 14 days, also on a drain with nothing new', async () => {
    await setMeta(SUGGESTIONS_KEY, [
      { ...note({ day: '2026-10-28' }), id: 'old' },
      { ...note({ day: '2026-10-29' }), id: 'kept' },
    ] satisfies Suggestion[]);
    await drain(fakeService([]));
    expect((await readSuggestions()).map((s) => s.id)).toEqual(['kept']);
    expect(keep([{ ...note({ day: '2026-11-13' }), id: 'future' }], '2026-11-12')).toEqual([]);
  });
});

describe('covered by a booking: gone (§2, case 5)', () => {
  const s = { ...note(), id: 's1' };
  const b = (o: object = {}) => ({
    id: 'b',
    kind: 'expense' as const,
    amountMinor: 1290,
    date: '2026-11-12',
    payee: 'Bäckerei Beispiel GmbH',
    ...o,
  });

  it("same amount, ±3 days, the booking's payee word in the merchant (or no payee)", () => {
    expect(coveredBy(s, b())).toBe(true);
    expect(coveredBy(s, b({ date: '2026-11-09' }))).toBe(true);
    expect(coveredBy(s, b({ payee: undefined }))).toBe(true);
    expect(coveredBy(s, b({ date: '2026-11-08' }))).toBe(false);
    expect(coveredBy(s, b({ amountMinor: 1291 }))).toBe(false);
    expect(coveredBy(s, b({ payee: 'Kiosk Ecke' }))).toBe(false);
    expect(coveredBy(s, b({ kind: 'income' }))).toBe(false);
    expect(coveredBy(s, b({ transferId: 't' }))).toBe(false);
  });

  it('an imported booking hides the suggestion; one booking covers one suggestion only; other currencies never show', () => {
    const two = [s, { ...s, id: 's2' }];
    expect(visible(two, [b()], 'EUR').map((x) => x.id)).toEqual(['s2']);
    expect(visible(two, [], 'EUR')).toHaveLength(2);
    expect(visible([{ ...s, currency: 'USD' }], [], 'EUR')).toEqual([]);
  });

  it('after a real import the suggestion disappears from what is shown', async () => {
    await drain(fakeService([note()]));
    const giro = (await accountRepo.active().toArray())[0]!;
    await transactionRepo.create({
      accountId: giro.id,
      kind: 'expense',
      amountMinor: 1290,
      date: '2026-11-13',
      payee: 'BÄCKEREI BEISPIEL KARTENZAHLUNG',
      bankRef: 'key:abc',
    });
    expect(visible(await readSuggestions(), await txs(), 'EUR')).toEqual([]);
  });
});

describe('switch-off and unticking', () => {
  it("clears all, or one app's", async () => {
    await drain(fakeService([note(), note({ app: 'paypal', merchant: 'Kiosk Ecke' })]));
    await clearSuggestions('wallet');
    expect((await readSuggestions()).map((s) => s.app)).toEqual(['paypal']);
    await clearSuggestions();
    expect(await getMeta(SUGGESTIONS_KEY)).toEqual([]);
  });
});

it('no log carries a text, a merchant or an amount', async () => {
  const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((k) =>
    vi.spyOn(console, k).mockImplementation(() => {}),
  );
  try {
    await drain(fakeService([note({ merchant: 'Zuckerbäckerei Schlehdorn', amountMinor: 4321 })]));
    const failing = fakeService([]);
    failing.takePending = async () => {
      throw new Error('boom');
    };
    await drain(failing);
    const [s] = await readSuggestions();
    const booked = await bookSuggestion(s!, await data());
    await unbookSuggestion(s!, booked!);
    await dismissSuggestion((await readSuggestions())[0]!);
    const logged = spies
      .flatMap((sp) => sp.mock.calls.flat())
      .map(String)
      .join(' ');
    expect(logged).not.toMatch(/Schlehdorn|43,21|4321|43\.21/);
  } finally {
    for (const sp of spies) sp.mockRestore();
  }
});
