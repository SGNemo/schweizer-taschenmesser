/**
 * The value that makes a booking "known" on the next import (CONCEPT-INTAKE §2): the bank's own reference where the
 * file has one, else `key:` + a hash of today's dedupe key with its per-file occurrence number – so a re-imported CSV
 * is recognised even after a join changed the booking's note.
 */
import { bankDedupeKey, type BankTransaction } from '@/core/io/bank';

export const KEY_REF_PREFIX = 'key:';

export async function sha256hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** `n`: the occurrence number of the same `bankDedupeKey` in this file (1 for the first), not the row index. */
export async function refOf(tx: BankTransaction, n: number): Promise<string> {
  if (tx.bankRef) return tx.bankRef;
  return KEY_REF_PREFIX + (await sha256hex(`${bankDedupeKey(tx)}#${n}`)).slice(0, 32);
}

export const isKeyRef = (ref: string | undefined): boolean =>
  ref !== undefined && ref.startsWith(KEY_REF_PREFIX);

/** The dedupe key with its occurrence number for every row, in order (two equal coffees on a day are `#1`, `#2`). */
export function occurrenceKeys(rows: readonly BankTransaction[]): { key: string; n: number }[] {
  const seen = new Map<string, number>();
  return rows.map((tx) => {
    const base = bankDedupeKey(tx);
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return { key: `${base}#${n}`, n };
  });
}
