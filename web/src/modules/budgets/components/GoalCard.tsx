/**
 * A savings goal's card (finance & saving, mockups `p2-save`, `p3-save-states`): name and ⋯, "790 von 1.200 €", the
 * bar, the plan line, where the money lies (or the one question "Wo liegt das Geld?"), the last withdrawal and
 * "Etwas dazulegen". A reached goal says "Geschafft. …" once, then folds under "Erreicht".
 */
import { useId, useState } from 'react';
import type { Stored } from '@/core/db/types';
import { useAmountMask } from '@/core/focus/maskAmounts';
import { useValuesMasked } from '@/core/focus/reveal';
import { currencyOf, formatMoney } from '@/core/money';
import { formatDay } from '@/core/time/dates';
import { t } from '@/strings';
import { Button, Card, HuePlate, Icon, Progress, RowMenu, SensitiveValue } from '@/ui';
import { goalPace, goalPlan, goalProgress, paceReachedOn } from '../compute';
import { planWhen } from '../proposal';
import { goalRepo } from '../repo';
import { ELSEWHERE, type Deposit, type Goal } from '../schema';
import type { Account } from '../saving';
import styles from '../routes/budgets.module.css';
import { tBudgets } from '@/strings.budgets';

/** The plan line of COPY §6: "150 € im Monat · im Februar erreicht", or "ohne festen Betrag". */
export function planLine(goal: Goal, saved: number, today: string): string {
  const rate = goal.monthlyRateMinor;
  if (!rate) return t.budgets.saving.goal.noRate;
  const money = formatMoney(rate, currencyOf(goal));
  const plan = goalPlan(goal, saved, today);
  if (!plan) return t.budgets.saving.goal.noRate;
  const when = planWhen(plan.reachedOn, today);
  if (when.kind === 'thisMonth') return t.budgets.saving.goal.planThisMonth(money);
  const month = formatDay(`${when.month}-01`, 'LLLL');
  return when.kind === 'month'
    ? t.budgets.saving.goal.plan(money, month)
    : t.budgets.saving.goal.planYear(money, month, when.month.slice(0, 4));
}

/** "Liegt auf: …" for a goal, or undefined when the question is open (no account, or the account is gone). */
export function liesLine(goal: Goal, accounts: readonly Account[]): string | undefined {
  if (goal.accountId === ELSEWHERE)
    return t.budgets.saving.goal.lies(t.budgets.saving.goal.whereElsewhere);
  const account = accounts.find((a) => a.id === goal.accountId);
  if (!account) return undefined;
  return account.counts
    ? t.budgets.saving.goal.liesCounting(account.name)
    : t.budgets.saving.goal.lies(account.name);
}

export function GoalCard({
  goal,
  deposits,
  accounts,
  allAccounts,
  today,
  reachedNow,
  onEdit,
  onDeposit,
  onWithdraw,
  onHistory,
}: {
  goal: Stored<Goal>;
  deposits: readonly Stored<Deposit>[];
  /** Finance's accounts of the main currency; undefined while loading or with Finanzen off (no question then). */
  accounts: readonly Account[] | undefined;
  /** Every account, any currency: a goal on an account of another currency still says where it lies. */
  allAccounts?: readonly Account[];
  today: string;
  /** Show "Geschafft." (the first time this device sees the goal reached). */
  reachedNow: boolean;
  onEdit: () => void;
  onDeposit: () => void;
  onWithdraw: () => void;
  onHistory: () => void;
}) {
  const hide = useValuesMasked();
  const mask = useAmountMask();
  const [menu, setMenu] = useState(false);
  const cur = currencyOf(goal);
  const p = goalProgress(goal, deposits, today);
  const progress = t.budgets.saving.goal.progress(
    formatMoney(p.saved, cur),
    formatMoney(goal.targetMinor, cur),
  );
  const pace = goalPace(goal, p.saved, today);
  const paceReach =
    pace !== undefined && !goal.monthlyRateMinor
      ? paceReachedOn(goal, p.saved, pace, today)
      : undefined;
  const lies = accounts ? liesLine(goal, allAccounts ?? accounts) : undefined;
  // A reached goal no longer asks: it is done, the question would only be noise.
  const ask = accounts !== undefined && accounts.length > 0 && lies === undefined && !p.reached;
  const last = [...deposits].sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt,
  )[0];
  const withdrawal = last && last.amountMinor < 0 ? last : undefined;
  const titleId = useId();

  return (
    <Card as="li" className={styles.goalCard} data-testid="goal-card" aria-labelledby={titleId}>
      <div className={styles.goalHead}>
        <HuePlate hue="moss" icon="target" size="sm" />
        <h3 className={styles.goalName} id={titleId}>
          {goal.name}
        </h3>
        <RowMenu
          label={t.budgets.saving.goal.more(goal.name)}
          open={menu}
          onOpenChange={setMenu}
          items={[
            { id: 'edit', label: t.actions.edit, onSelect: onEdit },
            { id: 'out', label: t.budgets.saving.goal.withdraw, onSelect: onWithdraw },
            { id: 'history', label: tBudgets.history, onSelect: onHistory },
          ]}
        />
      </div>
      {reachedNow && p.reached ? (
        <p className={styles.goalReached} data-testid="goal-reached">
          {mask(t.budgets.saving.goal.reached(formatMoney(goal.targetMinor, cur), goal.name))}
        </p>
      ) : (
        <SensitiveValue>
          <p className={styles.goalFigure} data-testid="goal-figure">
            {progress}
          </p>
        </SensitiveValue>
      )}
      <div className={styles.goalBar}>
        {hide ? (
          <div aria-hidden="true">
            <Progress value={0} max={1} label={goal.name} outline />
          </div>
        ) : (
          <Progress
            value={p.saved}
            max={goal.targetMinor}
            label={goal.name}
            outline
            valueText={progress}
          />
        )}
      </div>
      {p.reached ? null : (
        <p className={styles.note} data-testid="goal-plan">
          {mask(
            // A deadline without a planned rate: what it takes per month to make it (as before package 3).
            !goal.monthlyRateMinor && p.perMonth !== undefined
              ? tBudgets.perMonth(formatMoney(p.perMonth, cur))
              : planLine(goal, p.saved, today),
          )}
        </p>
      )}
      {pace !== undefined && !p.reached ? (
        // With "Gespart seit": what goes in on average, and – without a planned rate – when that pace reaches the goal.
        <p className={styles.note} data-testid="goal-pace">
          {mask(t.budgets.ext.goal.pace(formatMoney(pace, cur)))}
          {paceReach ? ` ${t.budgets.ext.goal.paceReach(formatDay(paceReach, 'LLLL yyyy'))}` : ''}
        </p>
      ) : null}
      {lies ? (
        <p className={styles.note} data-testid="goal-lies">
          {lies}
        </p>
      ) : null}
      {withdrawal ? (
        <p className={styles.note} data-testid="goal-withdrawn">
          <Icon name="undo" size={14} /> {t.budgets.saving.goal.withdrawn}
          <span aria-hidden="true"> · </span>
          <span className="sr-only">, </span>
          {mask(formatMoney(-withdrawal.amountMinor, cur))}
          <span aria-hidden="true"> · </span>
          <span className="sr-only">, </span>
          {formatDay(withdrawal.date, 'd. MMM')}
        </p>
      ) : null}
      {ask && accounts ? <WhereAsk goal={goal} accounts={accounts} /> : null}
      {p.reached ? null : (
        <div className={styles.goalActions}>
          <Button onClick={onDeposit}>{t.budgets.saving.deposit.open}</Button>
        </div>
      )}
    </Card>
  );
}

/**
 * "Wo liegt das Geld?" once on a goal without an account (or whose account is gone): up to two accounts as buttons,
 * more as a radio list with one "Speichern"; always "Woanders". Nothing is set aside until it is answered.
 */
function WhereAsk({ goal, accounts }: { goal: Stored<Goal>; accounts: readonly Account[] }) {
  const legendId = useId();
  const [pick, setPick] = useState('');
  const answer = (accountId: string) => goalRepo.update(goal.id, { accountId });
  const options = [
    ...accounts.map((a) => ({ id: a.id, name: a.name })),
    { id: ELSEWHERE, name: t.budgets.saving.goal.whereElsewhere },
  ];
  return (
    <fieldset className={styles.whereBox} data-testid="goal-where">
      <legend className={styles.whereTitle} id={legendId}>
        {t.budgets.saving.goal.whereAsk}
      </legend>
      <p className={styles.note}>{t.budgets.saving.goal.whereHint}</p>
      {accounts.length <= 2 ? (
        <div className={styles.whereButtons} role="group" aria-labelledby={legendId}>
          {options.map((o) => (
            <Button key={o.id} size="sm" onClick={() => void answer(o.id)}>
              {o.name}
            </Button>
          ))}
        </div>
      ) : (
        <>
          <div className={styles.whereRadios} role="radiogroup" aria-labelledby={legendId}>
            {options.map((o) => (
              <label key={o.id} className={styles.whereRadio}>
                <input
                  type="radio"
                  name={`where-${goal.id}`}
                  value={o.id}
                  checked={pick === o.id}
                  onChange={() => setPick(o.id)}
                />
                {o.name}
              </label>
            ))}
          </div>
          <div>
            <Button size="sm" disabled={!pick} onClick={() => void answer(pick)}>
              {t.actions.save}
            </Button>
          </div>
        </>
      )}
    </fieldset>
  );
}
