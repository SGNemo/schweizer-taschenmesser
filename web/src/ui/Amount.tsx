import type { ReactNode } from 'react';
import { HIDDEN_AMOUNT } from '@/core/focus/maskAmounts';
import { useValuesMasked } from '@/core/focus/reveal';
import { NoReadAid } from '@/core/text/ReadableText';
import { t } from '@/strings';

/**
 * One money amount in a row, a tile or a sentence of a money page or card. With "Werte ausblenden" on (and the view's
 * `RevealScope` not revealed) it is the quiet dots, and screen readers hear "Ausgeblendet": the amount is not in the
 * DOM at all, so neither text, `aria-label` nor `title` can carry it. Not a control of its own (a row may be a
 * button): the view's `SensitiveValue` (head figure, card figure) reveals every amount of the scope.
 * Strings for attributes: `useAmountLabel` (`core/focus/maskAmounts`).
 */
export function Amount({ children, className }: { children: ReactNode; className?: string }) {
  const masked = useValuesMasked();
  if (!masked) return className ? <span className={className}>{children}</span> : <>{children}</>;
  return (
    <span className={className} data-testid="amount-hidden">
      <NoReadAid>
        <span aria-hidden="true">{HIDDEN_AMOUNT}</span>
      </NoReadAid>
      <span className="sr-only">{t.widgets.valueHidden}</span>
    </span>
  );
}
