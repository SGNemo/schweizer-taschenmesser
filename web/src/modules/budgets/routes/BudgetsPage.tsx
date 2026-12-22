import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { getMeta, setMeta } from '@/core/db/metaKv';
import { loadModuleStates } from '@/core/modules/activation';
import { tBudgets } from '@/strings.budgets';
// Sanctioned cross-module read access (see CLAUDE.md): finance/public only.
import { listAccounts } from '@/modules/finance/public';
import { useSearchParams } from 'react-router';
import type { Stored } from '@/core/db/types';
import { useAmountMask } from '@/core/focus/maskAmounts';
import { currencyOf, formatMoney } from '@/core/money';
import { addMonthsToMonth, formatMonth, monthOf, parseDate, today } from '@/core/time/dates';
import { compareText, dateTimeFormat } from '@/core/i18n/format';
import { useSettings } from '@/core/settings/settings';
import { StartDataMenu } from '@/core/importer/StartDataMenu';
import { t } from '@/strings';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Icon,
  IconButton,
  ItemList,
  PageAction,
  PageHeader,
  patternStyles,
  Tabs,
  useAdvancedMenuItem,
  useOpenParam,
  useViewParam,
} from '@/ui';
import { openGoalsByNearest } from '../compute';
import { mainCurrencyOf, useBudgetData, useBudgetInsights } from '../data';
import { BudgetCharts, CardBar, ExampleBars, ForecastLine } from '../components/BudgetCharts';
import { DEFAULTS, settingsSchema } from '../settings';
import { HeroFigure, HeroSlot, SignatureMark } from '@/ui/identity';
import styles from './budgets.module.css';
import { monthRange } from '../period';
import {
  BudgetEditor,
  DepositDialog,
  GoalEditor,
  HistoryDialog,
  type BudgetTarget,
  type DepositTarget,
  type GoalTarget,
} from '../components/Editors';
import { GoalCard } from '../components/GoalCard';
import { REACHED_SHOWN_KEY } from '../saving';
import { budgetRepo, depositRepo, goalRepo } from '../repo';
import type { Goal } from '../schema';

// comfort-custom-row: budgets and goals are progress cards (bar, deposit buttons), not one-line rows.
type Tab = 'budgets' | 'goals';

/** "25. Nov. bis 24. Dez." for a budget month from payday to payday. */
function rangeText(month: string, payday: number): string {
  const { from, to } = monthRange(month, payday);
  const f = dateTimeFormat({ day: 'numeric', month: 'short' });
  return t.budgets.ext.settings.range(f.format(parseDate(from)), f.format(parseDate(to)));
}

export default function BudgetsPage() {
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>(params.get('tab') === 'goals' ? 'goals' : 'budgets');
  // `?view=over` (the jump from the planner's pile): the budgets tab, where an exceeded budget says so; read once.
  useViewParam(['over'] as const, () => setTab('budgets'));
  // Unset: the running budget month (with "ab Zahltag" it can differ from today's calendar month).
  const [picked, setMonth] = useState<string>();
  const { data, financeOn, loading } = useBudgetData(picked);
  const month = picked ?? data?.current ?? monthOf(today());
  const goals = useLiveQuery(
    async () => (await goalRepo.active().toArray()).sort((a, b) => a.createdAt - b.createdAt),
    [],
  );
  const deposits = useLiveQuery(() => depositRepo.active().toArray(), []);
  const [budgetTarget, setBudgetTarget] = useState<BudgetTarget>(null);
  useOpenParam((id) => budgetRepo.get(id), setBudgetTarget);
  const [goalTarget, setGoalTarget] = useState<GoalTarget>(null);
  useOpenParam((id) => goalRepo.get(id), setGoalTarget);
  const [depositTarget, setDepositTarget] = useState<DepositTarget>(null);
  const [showReached, setShowReached] = useState(false);
  // Main-currency accounts answer "Wo liegt das Geld?"; every account names where a goal's money lies.
  const accountLists = useLiveQuery(async () => {
    const states = await loadModuleStates();
    if (!states.finance) return undefined;
    const [main, all] = await Promise.all([listAccounts(), listAccounts({ allCurrencies: true })]);
    return { main, all };
  }, []);
  // `null`: this device never stored the list (first visit after the update, or a new device).
  const shownReached = useLiveQuery(
    async () => (await getMeta<string[]>(REACHED_SHOWN_KEY)) ?? null,
    [],
  );
  // Goals that said "Geschafft." in this view: they stay among the open ones until the page is left.
  const [reachedHere, setReachedHere] = useState<string[]>([]);
  const savedOf = (goalId: string) =>
    (deposits ?? []).filter((d) => d.goalId === goalId).reduce((s, d) => s + d.amountMinor, 0);
  const [historyFor, setHistoryFor] = useState<Stored<Goal> | null>(null);
  const day = today();
  const reachedIds = (goals ?? []).filter((g) => savedOf(g.id) >= g.targetMinor).map((g) => g.id);
  const freshReached =
    shownReached === undefined || shownReached === null || !goals || !deposits
      ? []
      : reachedIds.filter((id) => !(shownReached ?? []).includes(id) || reachedHere.includes(id));
  const openGoals = (goals ?? []).filter(
    (g) => !reachedIds.includes(g.id) || freshReached.includes(g.id),
  );
  const reachedGoals = (goals ?? []).filter(
    (g) => reachedIds.includes(g.id) && !freshReached.includes(g.id),
  );
  // "Geschafft." once per goal and device: remembered as soon as it is shown (`budgets.reachedShown`). The first time
  // a device keeps the list, goals reached before are stored as seen: only a reach this device sees says it.
  useEffect(() => {
    if (shownReached === null && goals && deposits) {
      void setMeta(REACHED_SHOWN_KEY, reachedIds);
      return;
    }
    const fresh = freshReached.filter((id) => !(shownReached ?? []).includes(id));
    if (fresh.length === 0) return;
    // State first, then the stored list: the card keeps its place while the live list catches up.
    void Promise.resolve()
      .then(() => setReachedHere((r) => [...r, ...fresh]))
      .then(() => setMeta(REACHED_SHOWN_KEY, [...(shownReached ?? []), ...fresh]));
  }, [freshReached.join(','), shownReached, goals === undefined, deposits === undefined]); // eslint-disable-line react-hooks/exhaustive-deps -- runs when the lists arrive or the fresh set or the stored list changes; goals and deposits are read at that render

  // `?deposit=<goalId>&amount=<cents>` (the proposal's "Anderer Betrag"): the deposit dialog with that amount. A
  // `deposit` that names no goal (the Merkliste's line, `deposit=1`) offers the open goals, the nearest preselected.
  const depositParam = params.get('deposit');
  const amountParam = Number(params.get('amount'));
  const paramGoal = depositParam ? goals?.find((g) => g.id === depositParam) : undefined;
  const choices = depositParam && !paramGoal ? openGoalsByNearest(goals ?? [], savedOf) : undefined;
  const pickedGoal = paramGoal ?? choices?.[0];
  const openDeposit: DepositTarget =
    depositTarget ??
    (pickedGoal
      ? {
          goal: pickedGoal,
          mode: 'in',
          amount: Number.isSafeInteger(amountParam) && amountParam > 0 ? amountParam : undefined,
          ...(choices && choices.length > 1 ? { choices } : {}),
        }
      : null);

  const goalCard = (g: Stored<Goal>) => (
    <GoalCard
      key={g.id}
      goal={g}
      deposits={(deposits ?? []).filter((d) => d.goalId === g.id)}
      accounts={accountLists?.main}
      allAccounts={accountLists?.all}
      today={day}
      reachedNow={freshReached.includes(g.id)}
      onEdit={() => setGoalTarget(g)}
      onDeposit={() => setDepositTarget({ goal: g, mode: 'in' })}
      onWithdraw={() => setDepositTarget({ goal: g, mode: 'out' })}
      onHistory={() => setHistoryFor(g)}
    />
  );

  // `?new=1` (Quick-Add) opens the create dialog of the current tab.
  const wantsNew = params.get('new');
  // Package 2's link may name the goal and its target: `?tab=goals&new=1&name=<text>&target=<cents>`.
  const targetParam = Number(params.get('target'));
  const openGoal =
    goalTarget ??
    (wantsNew && tab === 'goals'
      ? {
          draft: true as const,
          name: params.get('name')?.slice(0, 200) || undefined,
          targetMinor:
            Number.isSafeInteger(targetParam) && targetParam > 0 ? targetParam : undefined,
        }
      : null);
  const openBudget =
    budgetTarget ?? (wantsNew && tab === 'budgets' ? { draft: true as const } : null);
  const clearNew = () => wantsNew && setParams({}, { replace: true });

  const categories = data?.categories ?? [];
  const categoryName = (id: string) =>
    categories.find((c) => c.id === id)?.name ?? tBudgets.unknownCategory;
  const taken = new Set((data?.budgets ?? []).map((b) => b.categoryId));
  const rows = [...(data?.rows ?? [])].sort((a, b) =>
    compareText(categoryName(a.budget.categoryId), categoryName(b.budget.categoryId)),
  );
  const budgets = rows.map((r) => r.budget);
  // The head: what is still free in the main currency and where the spending went (decoration; the cards carry every number).
  const mainCurrency = mainCurrencyOf(budgets);
  const [prefs] = useSettings('module.budgets', settingsSchema, DEFAULTS);
  const inMain = rows.filter((r) => currencyOf(r.budget) === mainCurrency);
  const free = inMain.reduce((sum, r) => sum + Math.max(0, r.limit - r.spent), 0);
  const overCount = inMain.filter((r) => r.status.tone === 'over').length;
  const canAddBudget = Boolean(financeOn) && categories.some((c) => !taken.has(c.id));
  const advancedItem = useAdvancedMenuItem('budgets');
  const insights = useBudgetInsights(month, data, Boolean(prefs?.showCharts));
  // An empty view holds the one filled step itself (U26); the head's action steps back then.
  const emptyBudgets = !!data && budgets.length === 0 && Boolean(financeOn);
  const emptyGoals = !!goals && goals.length === 0;
  // "Werte ausblenden": the cards' amount lines hide their amounts (the head figure reveals the page).
  const mask = useAmountMask();

  return (
    <>
      <PageHeader
        title={tBudgets.title}
        // The month switch is a short first row; the goals start with cards.
        besideContent={tab === 'budgets'}
        views={
          <Tabs
            label={tBudgets.tabs}
            value={tab}
            options={[
              { value: 'budgets', label: tBudgets.tabBudgets },
              { value: 'goals', label: tBudgets.tabGoals },
            ]}
            onChange={setTab}
          />
        }
      >
        {tab === 'budgets' ? (
          <PageAction
            short={t.nav.plusThings.budget}
            variant={emptyBudgets && canAddBudget ? 'secondary' : 'primary'}
            disabled={!canAddBudget}
            onClick={() => setBudgetTarget({ draft: true })}
          >
            <Icon name="plus" size={18} />
            {tBudgets.addBudget}
          </PageAction>
        ) : (
          <PageAction
            short={t.budgets.meta.quickAdd}
            variant={emptyGoals ? 'secondary' : 'primary'}
            onClick={() => setGoalTarget({ draft: true })}
          >
            <Icon name="plus" size={18} />
            {tBudgets.addGoal}
          </PageAction>
        )}
        <StartDataMenu moduleId="budgets" items={[advancedItem]} />
      </PageHeader>
      {/* The head's figure. The budgets themselves are the cards below: no second copy of the fullest ones. */}
      {tab === 'budgets' && data && inMain.length > 0 && mainCurrency ? (
        <HeroSlot area="figure">
          <HeroFigure
            value={formatMoney(free, mainCurrency)}
            detail={t.budgets.ext.head.context(overCount)}
            sensitive
            testId="budgets-free"
          />
        </HeroSlot>
      ) : null}

      {tab === 'budgets' ? (
        <>
          {!loading && !financeOn ? (
            <EmptyState
              title={tBudgets.needFinance}
              motif={<SignatureMark id="envelope" size={64} />}
            >
              <p>{tBudgets.needFinanceHint}</p>
            </EmptyState>
          ) : (
            <>
              {/* Month navigation grouped like in Finanzen: ‹ month › side by side (U44). The fullest budgets are in
                  the head and on the cards; no third copy as chips. */}
              <div
                className={styles.monthNav}
                role="group"
                aria-label={tBudgets.month}
                data-testid="budget-month-nav"
              >
                <IconButton
                  label={tBudgets.prevMonth}
                  onClick={() => setMonth(addMonthsToMonth(month, -1))}
                >
                  <Icon name="chevronLeft" size={20} />
                </IconButton>
                <strong className={styles.monthLabel} aria-live="polite">
                  {formatMonth(month)}
                </strong>
                <IconButton
                  label={tBudgets.nextMonth}
                  onClick={() => setMonth(addMonthsToMonth(month, 1))}
                >
                  <Icon name="chevronRight" size={20} />
                </IconButton>
                {/* "Ab Zahltag": which days the budget month holds (25 Nov – 24 Dec is "Dezember"). */}
                {data && data.payday !== null && data.month === month ? (
                  <span className={styles.note} data-testid="budget-month-range">
                    {rangeText(data.month, data.payday)}
                  </span>
                ) : null}
              </div>
              {/* The month-end forecast: one calm line above the cards (each card carries its own bar). */}
              {data && mainCurrency ? <ForecastLine rows={rows} currency={mainCurrency} /> : null}
              {data && budgets.length === 0 ? (
                <EmptyState
                  title={tBudgets.emptyBudgets}
                  testId="budgets-empty"
                  motif={<SignatureMark id="envelope" size={64} />}
                >
                  {canAddBudget ? (
                    <Button variant="primary" onClick={() => setBudgetTarget({ draft: true })}>
                      {tBudgets.emptyBudgetAction}
                    </Button>
                  ) : null}
                  <ExampleBars />
                </EmptyState>
              ) : null}
              <ItemList layout="grid" label={tBudgets.listBudgets}>
                {rows.map((r) => {
                  const b = r.budget;
                  const s = r.status;
                  const cur = currencyOf(b);
                  const periodText =
                    r.period === 'quarter'
                      ? t.budgets.ext.period.quarterLabel(r.info.index, r.info.year)
                      : r.period === 'year'
                        ? String(r.info.year)
                        : '';
                  const carryText =
                    r.carry > 0
                      ? t.budgets.ext.carry.plus(formatMoney(r.carry, cur))
                      : r.carry < 0
                        ? t.budgets.ext.carry.minus(formatMoney(-r.carry, cur))
                        : '';
                  // Only a forecast that lands above the limit is worth a line (calm: no line while it looks fine).
                  const forecast =
                    r.projected !== undefined && s.tone !== 'over' && r.projected > r.limit
                      ? t.budgets.ext.forecast.over(formatMoney(r.projected - r.limit, cur))
                      : undefined;
                  return (
                    <Card as="li" key={b.id}>
                      <div className={styles.cardHead}>
                        <button
                          type="button"
                          className={`${patternStyles.main} ${styles.cardName}`}
                          onClick={() => setBudgetTarget(b)}
                        >
                          <span className={patternStyles.title}>{categoryName(b.categoryId)}</span>
                        </button>
                        {s.remaining >= 0 ? (
                          <span className={styles.cardLeft}>
                            {mask(tBudgets.left(formatMoney(s.remaining, cur)))}
                          </span>
                        ) : (
                          <span className={styles.cardOver} data-testid="budget-card-over">
                            <Icon name="alert" size={16} />
                            {mask(tBudgets.over(formatMoney(-s.remaining, cur)))}
                          </span>
                        )}
                      </div>
                      <CardBar row={r} name={categoryName(b.categoryId)} testId="budget-card-bar" />
                      <div className={styles.cardFoot}>
                        <span>
                          {mask(
                            tBudgets.spentOf(formatMoney(s.spent, cur), formatMoney(s.limit, cur)),
                          )}
                        </span>
                        <span>{s.pct} %</span>
                      </div>
                      {periodText || carryText ? (
                        <p className={styles.note} data-testid="budget-card-note">
                          {mask([periodText, carryText].filter(Boolean).join(' · '))}
                        </p>
                      ) : null}
                      {forecast ? (
                        <p className={styles.warnNote} data-testid="forecast-line">
                          {mask(forecast)}
                        </p>
                      ) : null}
                    </Card>
                  );
                })}
              </ItemList>
              {/* "Diagramme" switches these two only (trend and breakdown); the cards keep their bars. */}
              {data && budgets.length > 0 && prefs?.showCharts ? (
                <BudgetCharts
                  month={month}
                  data={data}
                  rows={rows}
                  insights={insights}
                  categoryName={categoryName}
                />
              ) : null}
            </>
          )}
        </>
      ) : (
        <>
          {goals && goals.length === 0 ? (
            <EmptyState
              title={t.budgets.saving.goal.empty}
              motif={<SignatureMark id="envelope" size={64} />}
            >
              <Button variant="primary" onClick={() => setGoalTarget({ draft: true })}>
                {t.budgets.saving.goal.emptyAction}
              </Button>
            </EmptyState>
          ) : null}
          {/* Two columns on a wide screen, one below 900 px (hand-off 03 "Layout"). */}
          <ul className={styles.goalGrid} aria-label={tBudgets.tabGoals}>
            {openGoals.map((g) => goalCard(g))}
          </ul>
          {reachedGoals.length > 0 ? (
            <div className={styles.reachedGroup}>
              <button
                type="button"
                className={styles.reachedToggle}
                aria-expanded={showReached}
                onClick={() => setShowReached((v) => !v)}
                data-testid="goals-reached-toggle"
              >
                <Icon name={showReached ? 'chevronDown' : 'chevronRight'} size={16} />
                {t.budgets.saving.goal.reachedGroup}
                <Badge>{reachedGoals.length}</Badge>
              </button>
              {showReached ? (
                <ul className={styles.goalGrid} aria-label={t.budgets.saving.goal.reachedGroup}>
                  {reachedGoals.map((g) => goalCard(g))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </>
      )}

      <BudgetEditor
        target={openBudget}
        categories={categories}
        taken={taken}
        month={month}
        onClose={() => {
          setBudgetTarget(null);
          clearNew();
        }}
      />
      <GoalEditor
        target={openGoal}
        onClose={() => {
          setGoalTarget(null);
          clearNew();
        }}
      />
      <DepositDialog
        target={openDeposit}
        savedOf={savedOf}
        onClose={() => {
          setDepositTarget(null);
          if (params.get('deposit')) setParams({ tab: 'goals' }, { replace: true });
        }}
      />
      <HistoryDialog
        goal={historyFor}
        deposits={(deposits ?? [])
          .filter((d) => d.goalId === historyFor?.id)
          .sort((a, b) => b.date.localeCompare(a.date))}
        onClose={() => setHistoryFor(null)}
      />
    </>
  );
}
