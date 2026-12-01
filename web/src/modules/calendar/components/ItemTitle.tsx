import { useAmountLabel, useAmountMask } from '@/core/focus/maskAmounts';

/**
 * The title of a calendar entry as text. Entries of other modules carry an amount in it ("Stadtwerke · 87,40 €",
 * invoices, subscriptions): with "Werte ausblenden" on only that amount becomes the quiet dots (screen readers hear
 * "Ausgeblendet"); the rest of the title stays. Every place the calendar shows an entry's title uses this; strings
 * for `title`/`aria-label` and string-only props use `useTitleLabel`.
 */
export function ItemTitle({ title }: { title: string }) {
  const mask = useAmountMask();
  return <>{mask(title)}</>;
}

/** For attribute strings and string-only props that carry an entry's title: its amounts become "Ausgeblendet". */
export const useTitleLabel = useAmountLabel;
