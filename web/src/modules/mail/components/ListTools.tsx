import type { Ref } from 'react';
import { tMail } from '@/strings.mail';
import { Button, SelectField } from '@/ui';
import { KIND_FILTERS, kindFilterOf, type KindFilter } from '../kinds';
import styles from './mail.module.css';

/** The row above the list: the „show“ choice, „all into the plan“ and the select switch. */
export function ListTools({
  rowRef,
  showKind,
  kind,
  personalOnly,
  update,
  planAllLabel,
  onPlanAll,
  showSelect,
  selecting,
  showSelectAll,
  onToggleSelect,
  onSelectAll,
}: {
  rowRef: Ref<HTMLDivElement>;
  showKind: boolean;
  kind: KindFilter | undefined;
  personalOnly: boolean;
  update: (next: Record<string, string | null>) => void;
  planAllLabel: string;
  /** Only where „all into the plan“ is offered. */
  onPlanAll?: () => void;
  showSelect: boolean;
  selecting: boolean;
  showSelectAll: boolean;
  onToggleSelect: () => void;
  onSelectAll: () => void;
}) {
  return (
    <div className={styles.row} ref={rowRef}>
      {showKind ? (
        // One quiet choice instead of a row of chips (stimulus budget): all, from people, invoices, newsletters.
        <div className={styles.picker}>
          <SelectField
            label={tMail.kind.show}
            labelHidden
            value={kind ?? (personalOnly ? 'personal' : 'all')}
            onChange={(e) => {
              const v = e.target.value;
              update({
                personal: v === 'personal' ? '1' : null,
                kind: kindFilterOf(v) ?? null,
                thread: null,
              });
            }}
          >
            <option value="all">{tMail.kind.all}</option>
            <option value="personal">{tMail.plan.personal}</option>
            {KIND_FILTERS.map((k) => (
              <option key={k} value={k}>
                {tMail.kind[k]}
              </option>
            ))}
          </SelectField>
        </div>
      ) : null}
      {onPlanAll ? (
        <Button variant="ghost" onClick={onPlanAll} data-testid="mail-plan-all-open">
          {planAllLabel}
        </Button>
      ) : null}
      {showSelect ? (
        <>
          <Button variant="ghost" onClick={onToggleSelect} data-testid="mail-select">
            {selecting ? tMail.batch.selectEnd : tMail.batch.select}
          </Button>
          {showSelectAll ? (
            <Button variant="ghost" onClick={onSelectAll}>
              {tMail.batch.selectAll}
            </Button>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
