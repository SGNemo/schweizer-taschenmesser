/**
 * The top of the finance page's tab "Monat" (finance & saving package 6, CONCEPT §7, mockup `p3-finance-page`):
 * "Noch frei" with the card's own body (one figure, one switch, recording, "Geht das?"), "So entsteht die Zahl" as a
 * folded block, and the budget rows with one goal from `moneyRows`. Every figure comes from the one `useFree()` result.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { getMeta, setMeta } from '@/core/db/metaKv';
import { useMoneyRows } from '@/core/modules/contributions';
import { formatMoney } from '@/core/money';
import { today } from '@/core/time/dates';
import { t } from '@/strings';
import { Button, Card, Icon } from '@/ui';
import { incomeCategoryName, incomeName } from '../incomeName';
import type { useFree } from '../summary';
import type { FinanceData } from '../types';
import { FreeCore, MoneyRowItem } from '../widgets/FreeWidget';
import cardStyles from '../widgets/FreeWidget.module.css';
import { FormulaBody } from './FormulaSheet';
import styles from '../routes/finance.module.css';

type Free = NonNullable<ReturnType<typeof useFree>>;

/** Device-local: whether the block "So entsteht die Zahl" is open (folded by default). */
export const FORMULA_OPEN_KEY = 'finance.formulaOpen';

/** Block 1: "Noch frei" – the card's body under an `h2`; without an account only the empty state. */
export function FreeBlock({ res, data, hide }: { res: Free; data: FinanceData; hide: boolean }) {
  if (res.free.state === 'noAccount')
    return (
      <Card className={styles.block} data-testid="free-block">
        <h2 className={styles.chartTitle}>{t.finance.page.freeBlock}</h2>
        <p className={styles.muted}>{t.finance.card.empty}</p>
      </Card>
    );
  return (
    <Card className={`${styles.block} ${cardStyles.card}`} data-testid="free-block">
      <FreeCore res={res} data={data} hide={hide} headingLevel={2} />
    </Card>
  );
}

/** Block 2: "So entsteht die Zahl", folded; one tap opens it, the state is kept per device. */
export function FormulaBlock({ res, data, hide }: { res: Free; data: FinanceData; hide: boolean }) {
  const open = useLiveQuery(async () => (await getMeta<boolean>(FORMULA_OPEN_KEY)) ?? false, []);
  const rows = useMoneyRows();
  if (res.free.state === 'noAccount') return null;
  const income = incomeName(
    incomeCategoryName(res.free.mainIncome?.categoryId, data.categories),
    true,
  );
  return (
    <Card className={styles.block} data-testid="formula-block">
      <h2 className={styles.foldTitle}>
        <Button
          variant="ghost"
          className={styles.foldButton}
          aria-expanded={Boolean(open)}
          onClick={() => void setMeta(FORMULA_OPEN_KEY, !open)}
          data-testid="formula-toggle"
        >
          <Icon name={open ? 'chevronDown' : 'chevronRight'} size={16} />
          {t.finance.page.howBlock}
        </Button>
      </h2>
      {open ? (
        <FormulaBody
          free={res.free}
          data={data}
          currency={res.input.currency}
          hide={hide}
          income={income}
          goals={(rows?.rows ?? []).filter((r) => r.currency === res.input.currency)}
          today={today()}
        />
      ) : null}
    </Card>
  );
}

/** Block 4: every budget and one goal, the card's rows (Budgets off: nothing). */
export function MoneyRowsBlock({ currency, hide }: { currency: string; hide: boolean }) {
  const rows = useMoneyRows();
  const own = (rows?.rows ?? []).filter((r) => r.currency === currency);
  const shown = [
    ...own.filter((r) => r.kind === 'budget'),
    ...own.filter((r) => r.kind === 'goal').slice(0, 1),
  ];
  if (shown.length === 0) return null;
  return (
    <Card className={styles.block} data-testid="money-rows-block">
      <h2 className={styles.chartTitle}>{t.budgets.meta.route}</h2>
      <ul className={cardStyles.rows}>
        {shown.map((r) => (
          <MoneyRowItem key={r.key} row={r} hide={hide} money={formatMoney} />
        ))}
      </ul>
    </Card>
  );
}
