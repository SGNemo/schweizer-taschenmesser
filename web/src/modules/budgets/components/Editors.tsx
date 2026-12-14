import { changedFields } from '@/core/db/patch';
import { useState } from 'react';
import type { Stored } from '@/core/db/types';
import {
  currencyOf,
  editCurrency,
  formatMoney,
  formatMoneyInput,
  isCurrencyCode,
  mainCurrency,
  parseMoney,
  storedCurrency,
} from '@/core/money';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router';
import { formatDay, formatMonth, today } from '@/core/time/dates';
import { loadHistory } from '../data';
import styles from '../routes/budgets.module.css';
import { t } from '@/strings';
import {
  Amount,
  AdvancedFields,
  CurrencyField,
  Button,
  Dialog,
  Form,
  FormActions,
  Icon,
  IconButton,
  patternStyles,
  Checkbox,
  SelectField,
  SensitiveValue,
  Split,
  Switch,
  TextField,
} from '@/ui';
import { tBudgets } from '@/strings.budgets';
// Sanctioned cross-module read access (see CLAUDE.md): finance/public only.
import { listAccounts } from '@/modules/finance/public';
import { loadModuleStates } from '@/core/modules/activation';
import { depositWithToast, removeDeposit, transferFor } from '../saving';
import { budgetRepo, deleteGoal, goalRepo } from '../repo';
import {
  BUDGET_PERIODS,
  ELSEWHERE,
  MAX_LIMIT_MINOR,
  type Budget,
  type BudgetPeriod,
  type Deposit,
  type Goal,
} from '../schema';
import { deleteWithUndo } from '@/core/undo/withToast';

function DeleteButton({ onDelete }: { onDelete: () => Promise<void> }) {
  return (
    <Button variant="danger" onClick={() => void onDelete()}>
      {t.actions.delete}
    </Button>
  );
}

/* ---------- Budget ---------- */

export type BudgetTarget = Stored<Budget> | { draft: true } | null;

export function BudgetEditor({
  target,
  categories,
  taken,
  month,
  onClose,
}: {
  target: BudgetTarget;
  categories: { id: string; name: string; parentId?: string }[];
  /** Category ids that already have a budget. */
  taken: Set<string>;
  /** The month shown on the page: the history ends with its period. */
  month: string;
  onClose: () => void;
}) {
  const existing = target && 'id' in target ? target : null;
  return (
    <Dialog
      askAfterTyping
      open={target !== null}
      onClose={onClose}
      title={existing ? tBudgets.editBudget : tBudgets.addBudget}
    >
      {target ? (
        <BudgetFields
          key={existing?.id ?? 'new'}
          existing={existing}
          categories={categories.filter((c) => c.id === existing?.categoryId || !taken.has(c.id))}
          allCategories={categories}
          month={month}
          onClose={onClose}
        />
      ) : null}
    </Dialog>
  );
}

function BudgetFields({
  existing,
  categories,
  allCategories,
  month,
  onClose,
}: {
  existing: Stored<Budget> | null;
  categories: { id: string; name: string; parentId?: string }[];
  allCategories: { id: string; name: string; parentId?: string }[];
  month: string;
  onClose: () => void;
}) {
  // The record as the editor opened it: only fields that differ from it are saved (QA X01).
  const [opened] = useState(existing);
  const [categoryId, setCategoryId] = useState(existing?.categoryId ?? categories[0]?.id ?? '');
  const [currency, setCurrency] = useState(editCurrency(existing));
  const [limit, setLimit] = useState(existing ? formatMoneyInput(existing.monthlyLimitMinor) : '');
  const [period, setPeriod] = useState<BudgetPeriod>(existing?.period ?? 'month');
  const [carryOver, setCarryOver] = useState(existing?.carryOver ?? false);
  const [warnAt, setWarnAt] = useState(
    existing?.warnAtPercent ? String(existing.warnAtPercent) : '',
  );
  const [error, setError] = useState('');
  const parentName = (id?: string) => allCategories.find((c) => c.id === id)?.name ?? '';

  async function save() {
    const monthlyLimitMinor = parseMoney(limit);
    if (!monthlyLimitMinor || monthlyLimitMinor < 1)
      return setError(t.money.invalidAmount(formatMoneyInput(1250)));
    if (!isCurrencyCode(currency)) return setError(t.money.currencyInvalid);
    if (monthlyLimitMinor > MAX_LIMIT_MINOR)
      return setError(tBudgets.limitTooHigh(formatMoney(MAX_LIMIT_MINOR, currency)));
    if (!categoryId) return;
    const warn = Number(warnAt);
    const data = {
      categoryId,
      monthlyLimitMinor,
      currency: storedCurrency(currency),
      period: period === 'month' ? undefined : period,
      carryOver: carryOver || undefined,
      warnAtPercent:
        warnAt.trim() !== '' && warn >= 10 && warn <= 99 ? Math.round(warn) : undefined,
    };
    if (existing) await budgetRepo.update(existing.id, changedFields(opened ?? existing, data));
    else await budgetRepo.create(data);
    onClose();
  }

  return (
    <Form onSubmit={save}>
      <SelectField
        label={tBudgets.category}
        value={categoryId}
        onChange={(e) => setCategoryId(e.target.value)}
        required
        data-autofocus
      >
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.parentId ? `${parentName(c.parentId)} › ${c.name}` : c.name}
          </option>
        ))}
      </SelectField>
      <TextField
        label={tBudgets.limit[period]}
        inputMode="decimal"
        placeholder="0,00"
        value={limit}
        onChange={(e) => {
          setLimit(e.target.value);
          setError('');
        }}
        error={error}
        required
      />
      <AdvancedFields
        moduleId="budgets"
        hasData={
          period !== 'month' ||
          carryOver ||
          warnAt !== '' ||
          editCurrency(existing) !== mainCurrency()
        }
      >
        <SelectField
          label={t.budgets.ext.period.label}
          value={period}
          onChange={(e) => setPeriod(e.target.value as BudgetPeriod)}
        >
          {BUDGET_PERIODS.map((p) => (
            <option key={p} value={p}>
              {t.budgets.ext.period[p]}
            </option>
          ))}
        </SelectField>
        <Switch label={t.budgets.ext.carry.label} checked={carryOver} onChange={setCarryOver} />
        <p className={patternStyles.muted}>{t.budgets.ext.carry.hint}</p>
        <TextField
          label={t.budgets.ext.warn.label}
          inputMode="numeric"
          placeholder="80"
          value={warnAt}
          onChange={(e) => setWarnAt(e.target.value.replace(/\D/g, '').slice(0, 2))}
          hint={t.budgets.ext.warn.hint}
        />
        <CurrencyField label={t.money.currency} value={currency} onChange={setCurrency} />
      </AdvancedFields>
      {existing ? (
        <BudgetHistory budget={existing} month={month} categories={allCategories} />
      ) : null}
      <FormActions
        start={
          existing ? (
            <DeleteButton
              onDelete={async () => {
                await deleteWithUndo(() => budgetRepo.remove(existing.id));
                onClose();
              }}
            />
          ) : undefined
        }
      >
        <Button onClick={onClose}>{t.actions.cancel}</Button>
        <Button type="submit" variant="primary" disabled={!categoryId}>
          {existing ? t.actions.save : tBudgets.addBudget}
        </Button>
      </FormActions>
    </Form>
  );
}

/** The last six periods of a budget: what each spent against the limit, with a link to the bookings of its last month. */
function BudgetHistory({
  budget,
  month,
  categories,
}: {
  budget: Stored<Budget>;
  month: string;
  categories: { id: string; name: string; parentId?: string }[];
}) {
  const rows = useLiveQuery(
    () => loadHistory(budget, month, categories),
    [budget, month, categories],
  );
  const cur = currencyOf(budget);
  const e = t.budgets.ext;
  if (!rows) return null;
  return (
    <section aria-label={e.history.title} data-testid="budget-history">
      <h3 className={styles.historyTitle}>{e.history.title}</h3>
      {/* A view inside the form: with "Werte ausblenden" one placeholder for the table, a tap reveals the page. */}
      <SensitiveValue>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">{e.history.period}</th>
              <th scope="col">{e.history.spent}</th>
              <th scope="col">{e.history.limit}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.info.months[0]}>
                <th scope="row">
                  {r.info.period === 'quarter'
                    ? e.period.quarterLabel(r.info.index, r.info.year)
                    : r.info.period === 'year'
                      ? String(r.info.year)
                      : formatMonth(r.month)}
                </th>
                <td>{formatMoney(r.spent, cur)}</td>
                <td>{formatMoney(budget.monthlyLimitMinor, cur)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </SensitiveValue>
      <Link
        to={`/finance?tab=transactions&month=${rows[rows.length - 1]?.info.months.at(-1) ?? month}&category=${encodeURIComponent(budget.categoryId)}`}
      >
        {e.history.bookings}
      </Link>
    </section>
  );
}

/* ---------- Goal ---------- */

/** A new goal may come prefilled (package 2's link `?tab=goals&new=1&name=…&target=<cents>`). */
export type GoalTarget = Stored<Goal> | { draft: true; name?: string; targetMinor?: number } | null;

export function GoalEditor({ target, onClose }: { target: GoalTarget; onClose: () => void }) {
  const existing = target && 'id' in target ? target : null;
  return (
    <Dialog
      askAfterTyping
      open={target !== null}
      onClose={onClose}
      title={existing ? tBudgets.editGoal : tBudgets.addGoal}
    >
      {target ? (
        <GoalFields
          key={existing?.id ?? 'new'}
          existing={existing}
          prefill={existing ? undefined : (target as { name?: string; targetMinor?: number })}
          onClose={onClose}
        />
      ) : null}
    </Dialog>
  );
}

function GoalFields({
  existing,
  prefill,
  onClose,
}: {
  existing: Stored<Goal> | null;
  prefill?: { name?: string; targetMinor?: number };
  onClose: () => void;
}) {
  // The record as the editor opened it: only fields that differ from it are saved (QA X01).
  const [opened] = useState(existing);
  const [name, setName] = useState(existing?.name ?? prefill?.name ?? '');
  const [currency, setCurrency] = useState(editCurrency(existing));
  const [target, setTarget] = useState(
    existing
      ? formatMoneyInput(existing.targetMinor)
      : prefill?.targetMinor
        ? formatMoneyInput(prefill.targetMinor)
        : '',
  );
  // Only while Finanzen is on: without it there is no account to name.
  const accounts = useLiveQuery(async () => {
    const states = await loadModuleStates();
    return states.finance ? listAccounts() : null;
  }, []);
  const [accountId, setAccountId] = useState(existing?.accountId ?? '');
  const [deadline, setDeadline] = useState(existing?.deadline ?? '');
  const [rate, setRate] = useState(
    existing?.monthlyRateMinor ? formatMoneyInput(existing.monthlyRateMinor) : '',
  );
  const [startDate, setStartDate] = useState(existing?.startDate ?? '');
  const [note, setNote] = useState(existing?.note ?? '');
  const [error, setError] = useState('');

  async function save() {
    // A text of only spaces passes the field's `required` but not the schema: say so (QA X34).
    if (!name.trim()) return setError(t.form.required);
    const targetMinor = parseMoney(target);
    if (!targetMinor || targetMinor < 1)
      return setError(t.money.invalidAmount(formatMoneyInput(1250)));
    if (!isCurrencyCode(currency)) return setError(t.money.currencyInvalid);
    const data = {
      name: name.trim(),
      targetMinor,
      currency: storedCurrency(currency),
      deadline: deadline || undefined,
      monthlyRateMinor: parseMoney(rate) || undefined,
      startDate: startDate || undefined,
      accountId: accountId || undefined,
      note: note.trim() || undefined,
    };
    if (existing) await goalRepo.update(existing.id, changedFields(opened ?? existing, data));
    else await goalRepo.create(data);
    onClose();
  }

  return (
    <Form onSubmit={save}>
      <TextField
        label={tBudgets.goalName}
        value={name}
        onChange={(e) => setName(e.target.value)}
        required
        data-autofocus
      />
      <Split>
        <TextField
          label={tBudgets.target}
          inputMode="decimal"
          placeholder="0,00"
          value={target}
          onChange={(e) => {
            setTarget(e.target.value);
            setError('');
          }}
          error={error}
          required
        />
        <TextField
          label={tBudgets.deadline}
          type="date"
          value={deadline}
          onChange={(e) => setDeadline(e.target.value)}
        />
      </Split>
      {/* Where the money lies (hand-off 03): on a counting account the goal's money is set aside from "Noch frei". */}
      {accounts === null ? null : (
        <SelectField
          label={t.budgets.saving.goal.whereField}
          value={accountId}
          onChange={(e) => setAccountId(e.target.value)}
        >
          <option value="">–</option>
          {(accounts ?? []).map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
          <option value={ELSEWHERE}>{t.budgets.saving.goal.whereElsewhere}</option>
        </SelectField>
      )}
      <AdvancedFields
        moduleId="budgets"
        hasData={rate !== '' || startDate !== '' || editCurrency(existing) !== mainCurrency()}
      >
        <TextField
          label={t.budgets.ext.goal.rate}
          inputMode="decimal"
          placeholder="0,00"
          value={rate}
          onChange={(e) => setRate(e.target.value)}
          hint={t.budgets.ext.goal.rateHint}
        />
        <TextField
          label={t.budgets.ext.goal.start}
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          hint={t.budgets.ext.goal.startHint}
        />
        <CurrencyField label={t.money.currency} value={currency} onChange={setCurrency} />
      </AdvancedFields>
      <TextField label={t.form.note} value={note} onChange={(e) => setNote(e.target.value)} />
      <FormActions
        start={
          existing ? (
            <DeleteButton
              onDelete={async () => {
                await deleteWithUndo(() => deleteGoal(existing.id));
                onClose();
              }}
            />
          ) : undefined
        }
      >
        <Button onClick={onClose}>{t.actions.cancel}</Button>
        <Button type="submit" variant="primary">
          {existing ? t.actions.save : tBudgets.addGoal}
        </Button>
      </FormActions>
    </Form>
  );
}

/* ---------- Deposit ---------- */

/** "Etwas dazulegen" (`in`) or "Etwas herausnehmen" (`out`) for a goal; `amount` prefills (the proposal's rate). */
export type DepositTarget = {
  goal: Stored<Goal>;
  mode: 'in' | 'out';
  amount?: number;
  /** A link that named no goal (the Merkliste's "In ein Sparziel legen"): the open goals to choose from, `goal` first. */
  choices?: Stored<Goal>[];
} | null;

export function DepositDialog({
  target,
  savedOf,
  onClose,
}: {
  target: DepositTarget;
  /** What a goal holds now (the line under the title). */
  savedOf: (goalId: string) => number;
  onClose: () => void;
}) {
  const goal = target?.goal;
  return (
    <Dialog
      askAfterTyping
      open={target !== null}
      onClose={onClose}
      title={
        target?.mode === 'out' ? t.budgets.saving.goal.withdraw : t.budgets.saving.deposit.open
      }
    >
      {target && goal ? (
        <DepositFields
          key={`${goal.id}-${target.mode}`}
          goal={goal}
          choices={target.choices}
          mode={target.mode}
          amount={target.amount}
          savedOf={savedOf}
          onClose={onClose}
        />
      ) : null}
    </Dialog>
  );
}

function DepositFields({
  goal: first,
  choices,
  mode,
  amount: prefill,
  savedOf,
  onClose,
}: {
  goal: Stored<Goal>;
  choices?: Stored<Goal>[];
  mode: 'in' | 'out';
  amount?: number;
  savedOf: (goalId: string) => number;
  onClose: () => void;
}) {
  // Several open goals and none named: a choice, the one nearest to its target preselected (handoff 02).
  const [goalId, setGoalId] = useState(first.id);
  const goal = choices?.find((g) => g.id === goalId) ?? first;
  const savedMinor = savedOf(goal.id);
  const [amount, setAmount] = useState(prefill ? formatMoneyInput(prefill) : '');
  const [date, setDate] = useState(today());
  const [error, setError] = useState('');
  const [move, setMove] = useState(true);
  const accounts = useLiveQuery(() => listAccounts(), []);
  const transfer = mode === 'in' && accounts ? transferFor(goal, accounts) : undefined;
  const cur = currencyOf(goal);

  async function save() {
    const cents = parseMoney(amount);
    if (!cents || cents < 1) return setError(t.money.invalidAmount(formatMoneyInput(1250)));
    await depositWithToast({
      goal,
      amountMinor: mode === 'out' ? -cents : cents,
      date,
      transfer: Boolean(transfer) && move,
      accounts: accounts ?? [],
    });
    onClose();
  }

  return (
    <Form onSubmit={save}>
      {choices && choices.length > 1 ? (
        <SelectField
          label={t.budgets.saving.deposit.goal}
          value={goal.id}
          onChange={(e) => setGoalId(e.target.value)}
          data-testid="deposit-goal"
        >
          {choices.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </SelectField>
      ) : null}
      <p className={patternStyles.muted}>
        {goal.name}
        <span aria-hidden="true"> · </span>
        <span className="sr-only">, </span>
        <SensitiveValue>
          {t.budgets.saving.goal.progress(
            formatMoney(savedMinor, cur),
            formatMoney(goal.targetMinor, cur),
          )}
        </SensitiveValue>
      </p>
      <Split>
        <TextField
          label={t.money.amount}
          inputMode="decimal"
          placeholder="0,00"
          value={amount}
          onChange={(e) => {
            setAmount(e.target.value);
            setError('');
          }}
          error={error}
          required
          data-autofocus
        />
        <TextField
          label={t.form.date}
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </Split>
      {transfer ? (
        <Checkbox
          checked={move}
          onChange={(e) => setMove(e.target.checked)}
          aria-label={t.budgets.saving.deposit.transferSr(transfer.from.name, transfer.to.name)}
          label={t.budgets.saving.deposit.transfer(transfer.from.name, transfer.to.name)}
        />
      ) : null}
      <FormActions>
        <Button onClick={onClose}>{t.actions.cancel}</Button>
        <Button type="submit" variant="primary">
          {mode === 'in' ? t.budgets.saving.deposit.save : t.actions.save}
        </Button>
      </FormActions>
    </Form>
  );
}

/* ---------- Deposit history ---------- */

export function HistoryDialog({
  goal,
  deposits,
  onClose,
}: {
  goal: Stored<Goal> | null;
  deposits: Stored<Deposit>[];
  onClose: () => void;
}) {
  return (
    <Dialog
      askAfterTyping
      open={goal !== null}
      onClose={onClose}
      title={goal ? tBudgets.historyTitle(goal.name) : ''}
    >
      {goal ? (
        deposits.length === 0 ? (
          <p>{tBudgets.noDeposits}</p>
        ) : (
          <>
            {/* The dialog's figure: with "Werte ausblenden" its tap reveals the amounts of the list below. */}
            <p className={patternStyles.muted} data-testid="history-figure">
              <SensitiveValue>
                {t.budgets.saving.goal.progress(
                  formatMoney(
                    deposits.reduce((sum, d) => sum + d.amountMinor, 0),
                    currencyOf(goal),
                  ),
                  formatMoney(goal.targetMinor, currencyOf(goal)),
                )}
              </SensitiveValue>
            </p>
            <ul className={patternStyles.plainList}>
              {deposits.map((d) => (
                <li key={d.id} className={styles.depositRow}>
                  <span className={patternStyles.grow}>
                    {formatDay(d.date, 'P')}
                    {d.amountMinor < 0 ? ` · ${t.budgets.saving.goal.withdrawn}` : ''}
                  </span>
                  <Amount className={styles.depositAmount}>
                    {formatMoney(d.amountMinor, currencyOf(goal))}
                  </Amount>
                  <IconButton
                    label={`${t.actions.delete}: ${d.date}`}
                    onClick={() => void deleteWithUndo(() => removeDeposit(d.id))}
                  >
                    <Icon name="trash" />
                  </IconButton>
                </li>
              ))}
            </ul>
          </>
        )
      ) : null}
    </Dialog>
  );
}
