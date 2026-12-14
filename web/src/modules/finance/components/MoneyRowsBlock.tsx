/**
 * Budgets and one goal on the finance page (hand-off 06): every budget row and the nearest goal Budgets contributes
 * through `moneyRows` (the same rows and row component as the card "Geld"), each linking to Budgets. Absent while
 * Budgets is off or has nothing to show.
 */
import type { MoneyRow } from '@/core/modules/types';
import { formatMoney } from '@/core/money';
import { Card } from '@/ui';
import { MoneyRowItem } from './FreeParts';
import cardStyles from '../widgets/FreeWidget.module.css';
import styles from './pageBlocks.module.css';
import { tBudgets } from '@/strings.budgets';

export function MoneyRowsBlock({
  rows: all,
  currency,
  hide,
}: {
  /** `useMoneyRows()` rows, read once by the caller. */
  rows: readonly MoneyRow[];
  currency: string;
  hide: boolean;
}) {
  const rows = all.filter((r) => r.currency === currency);
  const shown = [
    ...rows.filter((r) => r.kind === 'budget'),
    ...rows.filter((r) => r.kind === 'goal').slice(0, 1),
  ];
  if (shown.length === 0) return null;
  return (
    <section className={styles.blk} aria-labelledby="money-rows-title" data-testid="money-rows">
      <h2 className={styles.blockH} id="money-rows-title">
        {tBudgets.title}
      </h2>
      <Card>
        <ul className={`${cardStyles.rows} ${styles.moneyRows}`}>
          {shown.map((r) => (
            // No bars here: at most ten coloured things above the fold (Identity 4.0); the rows' words say it.
            <MoneyRowItem key={r.key} row={r} hide={hide} money={formatMoney} bar={false} />
          ))}
        </ul>
      </Card>
    </section>
  );
}
