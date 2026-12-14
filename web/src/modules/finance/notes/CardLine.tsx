/**
 * The card's one line to the waiting payment suggestions (package 5, A11Y §8): a link with the count as text, not
 * live. Loaded on its own (`React.lazy` in `FreeWidget`), so the card's first paint does not wait for the suggestion
 * store and the matching code; with no suggestion it draws nothing, so nothing shifts.
 */
import { Link } from 'react-router';
import type { Stored } from '@/core/db/types';
import type { Transaction } from '../schema';
import { useSuggestions, visible } from './suggestions';
import { tFinance } from '@/strings.finance';

export default function CardLine({
  txs,
  currency,
  className,
}: {
  txs: readonly Stored<Transaction>[];
  currency: string;
  className?: string;
}) {
  const n = visible(useSuggestions() ?? [], txs, currency).length;
  if (n === 0) return null;
  return (
    <p className={className}>
      <Link to="/finance?tab=transactions" data-testid="free-suggestions">
        {tFinance.notes.cardLine(n)}
      </Link>
    </p>
  );
}
