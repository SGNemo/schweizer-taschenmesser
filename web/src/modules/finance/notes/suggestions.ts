/**
 * Payment suggestions (finance & saving package 5, CONCEPT-INTAKE §4, rules `docs/rules/payment-notifications.md`).
 * The plugin's queue is drained into the device-local `_meta` key `finance.paymentSuggestions` on start and whenever
 * the app comes back to the front: never synced, never in a backup or diagnostics, not searchable, no `aiSchema`, no
 * data or Local API. At most 50, none older than 14 days. A suggestion never books itself (rule 4): only "Buchen"
 * makes an ordinary booking, which keeps neither the source app nor anything else of the notification.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { getMeta, setMeta } from '@/core/db/metaKv';
import { randomId } from '@/core/db/util';
import type { Stored } from '@/core/db/types';
import { getPlatform } from '@/core/platform';
import type { PaymentNote, PaymentNotesService } from '@/core/platform/types';
import { addDaysStr } from '@/core/time/dates';
import { today } from '@/core/time/now';
import { ownFits } from '../intake/match';
import type { Transaction } from '../schema';

export const SUGGESTIONS_KEY = 'finance.paymentSuggestions';
export const MAX_SUGGESTIONS = 50;
export const KEEP_DAYS = 14;

export interface Suggestion extends PaymentNote {
  id: string;
}

/** Not older than 14 days, not in the future, the newest 50 (in arrival order). */
export function keep(list: readonly Suggestion[], day: string): Suggestion[] {
  const oldest = addDaysStr(day, -KEEP_DAYS);
  return list.filter((s) => s.day >= oldest && s.day <= day).slice(-MAX_SUGGESTIONS);
}

/** Is the suggestion covered by this booking (§2, case 5: an imported or typed booking already stands for it)? */
export function coveredBy(
  s: Pick<Suggestion, 'amountMinor' | 'day' | 'merchant'>,
  b: Pick<Transaction, 'kind' | 'amountMinor' | 'date' | 'payee' | 'transferId'>,
): boolean {
  if (b.transferId) return false;
  return (
    ownFits(b, { amountMinor: -s.amountMinor, date: s.day, payee: s.merchant, purpose: '' }) !==
    undefined
  );
}

/**
 * The suggestions to show: the main currency only, and none a live booking covers. Each booking covers at most one
 * suggestion (two equal coffees, one typed: one suggestion stays).
 */
export function visible(
  list: readonly Suggestion[],
  txs: readonly Pick<
    Stored<Transaction>,
    'id' | 'kind' | 'amountMinor' | 'date' | 'payee' | 'transferId'
  >[],
  currency: string,
): Suggestion[] {
  const used = new Set<string>();
  return list.filter((s) => {
    if (s.currency !== currency) return false;
    const b = txs.find((x) => !used.has(x.id) && coveredBy(s, x));
    if (!b) return true;
    used.add(b.id);
    return false;
  });
}

export async function readSuggestions(): Promise<Suggestion[]> {
  return (await getMeta<Suggestion[]>(SUGGESTIONS_KEY)) ?? [];
}

async function write(list: readonly Suggestion[]): Promise<void> {
  await setMeta(SUGGESTIONS_KEY, keep(list, today()));
}

/** The stored suggestions, live (`undefined` while loading). */
export const useSuggestions = (): Suggestion[] | undefined =>
  useLiveQuery(async () => keep(await readSuggestions(), today()), []);

let draining: Promise<void> | null = null;

/** Takes every waiting note of the plugin once and keeps it as a suggestion. Nothing is booked. */
export function drain(
  service: PaymentNotesService | undefined = getPlatform().paymentNotes,
): Promise<void> {
  if (!service?.supported) return Promise.resolve();
  draining ??= (async () => {
    try {
      const notes = await service.takePending();
      if (notes.length === 0) {
        // Still drop what aged past 14 days.
        const stored = await readSuggestions();
        const kept = keep(stored, today());
        if (kept.length !== stored.length) await write(kept);
        return;
      }
      const stored = await readSuggestions();
      await write([...stored, ...notes.map((n) => ({ ...n, id: randomId() }))]);
    } catch {
      // The plugin is not there (an old shell) or failed: nothing to show; the notes wait in its queue.
    } finally {
      draining = null;
    }
  })();
  return draining;
}

export async function removeSuggestion(id: string): Promise<Suggestion | undefined> {
  const list = await readSuggestions();
  const gone = list.find((s) => s.id === id);
  if (gone) await write(list.filter((s) => s.id !== id));
  return gone;
}

/** Undo of "Verwerfen" / "Buchen": the suggestion comes back at its place. */
export async function restoreSuggestion(s: Suggestion, index?: number): Promise<void> {
  const list = (await readSuggestions()).filter((x) => x.id !== s.id);
  list.splice(index ?? list.length, 0, s);
  await write(list);
}

/** Unticked app or switched off: its (or every) waiting suggestion goes. */
export async function clearSuggestions(app?: string): Promise<void> {
  const list = await readSuggestions();
  await write(app ? list.filter((s) => s.app !== app) : []);
}

/** Runs while finance is on: drains now and whenever the app comes back to the front (Android APK only). */
export function startPaymentNotes(): () => void {
  if (!getPlatform().paymentNotes?.supported || typeof document === 'undefined') return () => {};
  void drain();
  const onVisible = () => {
    if (document.visibilityState === 'visible') void drain();
  };
  document.addEventListener('visibilitychange', onVisible);
  return () => document.removeEventListener('visibilitychange', onVisible);
}
