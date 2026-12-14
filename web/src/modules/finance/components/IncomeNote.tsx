/**
 * The waiting state's line (CONCEPT §1.3, A11Y §1): "Gehalt von heute ist noch nicht gebucht." with "Ist da" ·
 * "Kommt noch". Plain text, not a live region (it is there on load; A11Y open finding 2). "Ist da" books the
 * occurrence (`settleIncome`), the toast offers "Ändern" and "Rückgängig" (which also drops the period rest).
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useRef } from 'react';
import { getMeta } from '@/core/db/metaKv';
import { getHideValues } from '@/core/focus/hideValues';
import { formatMoney } from '@/core/money';
import { today } from '@/core/time/dates';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { Button, Icon } from '@/ui';
import {
  INCOME_LATER_KEY,
  laterActive,
  occurrenceId,
  setIncomeLater,
  settleIncome,
  unsettleIncome,
  type IncomeLater,
} from '../income';
import { shortDate } from './Amounts';
import styles from '../widgets/FreeWidget.module.css';
import { tFinance } from '@/strings.finance';

export function IncomeNote({
  root,
  due,
  amountMinor,
  currency,
  income,
  onSettled,
  onEdit,
}: {
  root: string;
  due: string;
  amountMinor: number;
  currency: string;
  /** `{income}` at a sentence start. */
  income: string;
  onSettled: () => void;
  onEdit: (id: string) => void;
}) {
  const day = today();
  const later = useLiveQuery(() => getMeta<IncomeLater>(INCOME_LATER_KEY), []);
  const sentenceRef = useRef<HTMLParagraphElement>(null);
  const folded = laterActive(later, root, due, day);
  const text =
    due === day ? t.finance.free.payToday(income) : t.finance.free.payLate(income, shortDate(due));

  async function arrived() {
    const id = await settleIncome(root, due, { amountMinor });
    if (!id) return;
    const hide = await getHideValues();
    const { toast } = useUiStore.getState();
    toast(
      hide
        ? t.finance.free.bookedToastHidden(income)
        : t.finance.free.bookedToast(income, formatMoney(amountMinor, currency)),
      {
        label: t.ui.undo,
        run: () => {
          void unsettleIncome(root, due).then(() => toast(t.ui.undone));
        },
      },
      'check',
      { label: tFinance.capture.change, run: () => onEdit(occurrenceId(root, due)) },
    );
    onSettled();
  }

  async function notYet() {
    await setIncomeLater(root, due);
    // The buttons fold away; the sentence keeps focus (never <body>).
    setTimeout(() => sentenceRef.current?.focus(), 0);
  }

  return (
    <div className={styles.payNote} data-testid="income-note">
      <Icon name="clock" size={16} />
      <p ref={sentenceRef} tabIndex={-1} id={`pay-${root}`} className={styles.payText}>
        {text}
      </p>
      {folded ? null : (
        <span className={styles.payActs} role="group" aria-labelledby={`pay-${root}`}>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void arrived()}
            data-testid="income-arrived"
          >
            {t.finance.free.arrived}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void notYet()}
            data-testid="income-later"
          >
            {t.finance.free.notYet}
          </Button>
        </span>
      )}
    </div>
  );
}
