/**
 * "So entsteht die Zahl" (mockup `p2-formula`, A11Y §2): what goes into "Noch frei", group by group, from the one
 * `free.ts` result. Group heads are disclosure buttons with their value in the name; symbols are hidden from screen
 * readers and replaced by words (open finding 10). Every amount masked while values are hidden.
 */
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { Stored } from '@/core/db/types';
import type { MoneyRow } from '@/core/modules/types';
import { formatMoney } from '@/core/money';
import { addDaysStr } from '@/core/time/dates';
import { t } from '@/strings';
import { Button, Dialog, Icon, SensitiveValue } from '@/ui';
import type { FreeGoing, FreeResult } from '../free';
import type { Account } from '../schema';
import type { FinanceData } from '../types';
import { freeOver } from '../freeView';
import { AccountEditor } from './Editors';
import { dayOfMonth, Masked, Num, sentence, shortDate, slot, weekdayName } from './Amounts';
import styles from '../widgets/FreeWidget.module.css';
import { tFinance } from '@/strings.finance';

/** Newest booking older than this many days: the sheet names the account's state ("Stand: …"). */
const STALE_DAYS = 14;

/** The first counting account whose newest booking is older than 14 days (accounts without bookings say nothing). */
export function staleAccount(
  accounts: readonly Stored<Account>[],
  txs: FinanceData['txs'],
  counting: readonly string[],
  today: string,
): { account: Stored<Account>; date: string } | undefined {
  const limit = addDaysStr(today, -STALE_DAYS);
  for (const id of counting) {
    const account = accounts.find((a) => a.id === id);
    if (!account) continue;
    let newest = '';
    for (const x of txs)
      if (x.accountId === id && x.date <= today && x.date > newest) newest = x.date;
    if (newest && newest < limit) return { account, date: newest };
  }
  return undefined;
}

function Group({
  title,
  value,
  srValue,
  open,
  onToggle,
  children,
}: {
  title: string;
  value: ReactNode;
  srValue: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className={styles.grp}>
      <div className={styles.fxRow}>
        <button
          type="button"
          className={styles.grpHead}
          aria-expanded={open}
          onClick={onToggle}
          aria-label={`${title}, ${srValue}`}
        >
          <Icon name={open ? 'chevronDown' : 'chevronRight'} size={16} />
          {title}
        </button>
        <span className={styles.fxValue} aria-hidden="true">
          {value}
        </span>
      </div>
      {open ? <ul className={styles.fxList}>{children}</ul> : null}
    </div>
  );
}

function Line({ label, value }: { label: ReactNode; value?: ReactNode }) {
  return (
    <li className={styles.fxSub}>
      <span>{label}</span>
      {value !== undefined ? <span className={styles.fxValue}>{value}</span> : null}
    </li>
  );
}

export interface FormulaProps {
  free: FreeResult;
  data: FinanceData;
  currency: string;
  hide: boolean;
  /** `{income}` at a sentence start. */
  income: string;
  goals: readonly MoneyRow[];
  today: string;
}

/** The sheet on the card: the content in a dialog. */
export function FormulaSheet({
  open,
  onClose,
  ...props
}: FormulaProps & { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title={tFinance.sheet.title} size="default">
      <FormulaBody {...props} onLeave={onClose} />
    </Dialog>
  );
}

/** What goes into "Noch frei", group by group: the sheet's content and the page's folded block (hand-off 06). */
export function FormulaBody({
  onLeave,
  free,
  data,
  currency,
  hide,
  income,
  goals,
  today,
}: FormulaProps & {
  /** A link inside leads away (the sheet closes). */
  onLeave?: () => void;
}) {
  const [openGroups, setOpenGroups] = useState({ spend: true, going: true, reserved: false });
  const [editAccount, setEditAccount] = useState<Stored<Account> | null>(null);
  const money = (m: number) => formatMoney(m, currency);
  const amount = (m: number): ReactNode => (hide ? <Masked /> : <Num>{money(m)}</Num>);
  const srAmount = (m: number) => (hide ? tFinance.sr.hiddenAmount : money(m));
  // The sheet's main figure: with "Werte ausblenden" the one tappable placeholder that reveals the whole view.
  const total = (m: number): ReactNode => (
    <SensitiveValue>
      <Num>{money(m)}</Num>
    </SensitiveValue>
  );
  // Per day / per week: "12,90 € fehlen" where the view went past 0, the same words as the figure (QA 7 G2), never 0,00 €.
  const viewAmount = (view: 'today' | 'week', m: number): ReactNode => {
    const over = freeOver(free, view);
    if (over === 0) return amount(m);
    return hide ? <Masked /> : <Num>{t.finance.free.over(money(over))}</Num>;
  };
  const minus = (m: number): ReactNode =>
    hide ? <Masked /> : <Num>{money(m === 0 ? 0 : -m)}</Num>;
  const name = (id: string) => data.accounts.find((a) => a.id === id)?.name ?? '';
  const waiting = free.state === 'waiting';
  const horizonText = shortDate(free.horizon);
  const toggle = (k: keyof typeof openGroups) => setOpenGroups((g) => ({ ...g, [k]: !g[k] }));

  const bySource = (s: FreeGoing['source']) => free.parts.going.filter((g) => g.source === s);
  const sum = (list: FreeGoing[]) => list.reduce((a, g) => a + g.minor, 0);
  const listText = (list: FreeGoing[]) =>
    list.map((g, i) => (
      <span key={`${g.ref}-${g.date}-${i}`}>
        {i > 0 ? (
          <>
            <span aria-hidden="true"> · </span>
            <span className="sr-only">, </span>
          </>
        ) : null}
        {g.label}{' '}
        {g.overdue ? (
          <span className={styles.overdue}>
            ({tFinance.sheet.deadlinePassed(shortDate(g.due ?? g.date))})
          </span>
        ) : (
          dayOfMonth(g.date)
        )}
      </span>
    ));
  const subs = bySource('subscription');
  const invoices = bySource('invoice');
  const repeats = bySource('repeat');
  const scheduled = bySource('scheduled');
  const counting = free.parts.spendable.map((s) => s.accountId);
  const stale = staleAccount(data.accounts, data.txs, counting, today);
  const goalName = (goalId: string) =>
    goals.find((g) => g.kind === 'goal' && g.key === `g-${goalId}`)?.title ?? goalId;
  const lastWeekDay = addDaysStr(today, free.weekDays - 1);

  return (
    <>
      <div className={styles.fx} data-testid="formula-sheet">
        <Group
          title={tFinance.sheet.toSpend}
          value={amount(free.spendableMinor)}
          srValue={srAmount(free.spendableMinor)}
          open={openGroups.spend}
          onToggle={() => toggle('spend')}
        >
          {free.parts.spendable.map((s) => (
            <Line key={s.accountId} label={name(s.accountId)} value={amount(s.minor)} />
          ))}
          {free.parts.leftOut.length > 0 ? (
            <li className={styles.fxSub}>
              <span>
                <span className={styles.muted}>
                  {free.parts.leftOut.map((id) => tFinance.sheet.notCounted(name(id))).join(', ')}
                </span>{' '}
                <span aria-hidden="true">· </span>
                <Link to="/finance?tab=accounts" className={styles.touchLink} onClick={onLeave}>
                  {tFinance.sheet.chooseAccounts}
                </Link>
              </span>
            </li>
          ) : null}
        </Group>
        <Group
          title={tFinance.sheet.goingOut(horizonText)}
          value={minus(free.goingMinor)}
          srValue={`${tFinance.sheet.srMinus} ${srAmount(free.goingMinor)}`}
          open={openGroups.going}
          onToggle={() => toggle('going')}
        >
          {subs.length > 0 ? (
            <Line
              label={
                <>
                  {tFinance.sheet.subscriptions('')}
                  {listText(subs)}
                </>
              }
              value={amount(sum(subs))}
            />
          ) : null}
          {invoices.length > 0 ? (
            <Line
              label={
                <>
                  {tFinance.sheet.invoices('')}
                  {listText(invoices)}
                </>
              }
              value={amount(sum(invoices))}
            />
          ) : null}
          {repeats.length > 0 ? (
            <Line
              label={
                <>
                  {tFinance.sheet.repeating('')}
                  {listText(repeats)}
                </>
              }
              value={amount(sum(repeats))}
            />
          ) : null}
          {scheduled.length > 0 ? (
            <Line
              label={
                <>
                  {tFinance.sheet.scheduled('')}
                  {listText(scheduled)}
                </>
              }
              value={amount(sum(scheduled))}
            />
          ) : null}
        </Group>
        <Group
          title={tFinance.sheet.setAside}
          value={minus(free.reservedMinor)}
          srValue={`${tFinance.sheet.srMinus} ${srAmount(free.reservedMinor)}`}
          open={openGroups.reserved}
          onToggle={() => toggle('reserved')}
        >
          {free.parts.reserved.map((r) => (
            <Line
              key={r.goalId}
              label={tFinance.sheet.goalOn(goalName(r.goalId), name(r.accountId))}
              value={amount(r.minor)}
            />
          ))}
        </Group>
        <div className={styles.fxTotal}>
          {waiting ? (
            <div className={`${styles.fxRow} ${styles.fxTotalRow}`}>
              <span className={styles.fxStrong}>{tFinance.sheet.waitingTotal}</span>
              <span className={styles.fxValue}>{total(free.stillThereMinor ?? 0)}</span>
            </div>
          ) : (
            <>
              <div className={`${styles.fxRow} ${styles.fxTotalRow}`}>
                <span className={styles.fxStrong}>{tFinance.sheet.total(horizonText)}</span>
                <span className={styles.fxValue}>{total(free.freeMinor)}</span>
              </div>
              <div className={styles.fxRow}>
                <span data-testid="formula-per-day">
                  {arrowLine(
                    tFinance.sheet.perDay(
                      slot(0),
                      free.days,
                      free.spentTodayMinor > 0 ? slot(1) : undefined,
                    ),
                    [
                      money(Math.max(0, free.freeMinor + free.spentTodayMinor)),
                      money(free.spentTodayMinor),
                    ],
                    hide,
                  )}
                </span>
                <span className={styles.fxValue}>{viewAmount('today', free.todayMinor)}</span>
              </div>
              <div className={styles.fxRow}>
                <span>
                  {arrowLine(
                    tFinance.sheet.perWeek(weekdayName(lastWeekDay), free.weekDays),
                    [],
                    hide,
                  )}
                </span>
                <span className={styles.fxValue}>{viewAmount('week', free.weekMinor)}</span>
              </div>
            </>
          )}
        </div>
        {stale ? (
          <p className={styles.meta} data-testid="formula-stale">
            {sentence(
              t.finance.free.sheet.stale(stale.account.name, shortDate(stale.date)),
              [],
              hide,
            )}{' '}
            <Button size="sm" variant="ghost" onClick={() => setEditAccount(stale.account)}>
              {tFinance.sheet.adjustBalance}
            </Button>
          </p>
        ) : null}
        <p className={styles.meta}>
          {free.mainIncome
            ? tFinance.sheet.footIncome(income, shortDate(free.mainIncome.due))
            : tFinance.sheet.footNoIncome}
        </p>
      </div>
      <AccountEditor target={editAccount} onClose={() => setEditAccount(null)} />
    </>
  );
}

/**
 * "1.165,13 € geteilt durch 23 Tage → heute": the arrow is hidden, the screen reader hears a comma. Amounts stand in
 * slots (`slot(i)`), masked while values are hidden. QA 8 G1: the sentence always names both numbers it divides.
 */
function arrowLine(text: string, amounts: readonly string[], hide: boolean): ReactNode {
  const [before = '', after] = text.split(' → ');
  if (after === undefined) return sentence(text, amounts, hide);
  return (
    <>
      {sentence(before, amounts, hide)}
      <span aria-hidden="true"> → </span>
      <span className="sr-only">, </span>
      {sentence(after, amounts, hide)}
    </>
  );
}
