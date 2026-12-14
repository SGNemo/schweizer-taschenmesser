/**
 * "Geht das?" (CONCEPT §4, handoff 02, A11Y §4; mockups `p2-check`, `p3-check-states`): an amount, what it is for, and
 * what stays free afterwards – live while typing, through `check.ts` (which runs `free.ts`). It informs, never
 * blocks: no colour judges, no icon warns. The buttons keep their order in every answer; "Ausgeben und buchen" is the
 * primary only when it fits today.
 */
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router';
import { bus } from '@/core/events';
import { useReveal, useValuesMasked } from '@/core/focus/reveal';
import { useModuleStates } from '@/core/modules/activation';
import { useMoneyRows } from '@/core/modules/contributions';
import { whenServicesSettled } from '@/core/modules/servicesReady';
import type { MoneyRow } from '@/core/modules/types';
import { formatMoney, formatMoneyInput, mainCurrency, parseMoney } from '@/core/money';
import { undoEntry } from '@/core/undo';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { Button, Dialog, TextField } from '@/ui';
import { guessCategory } from '../capture';
import { checkAfford, checkButtons, type CheckResult } from '../check';
import { incomeCategoryName, incomeName } from '../incomeName';
import { recordExpense, useCardConfirmation } from '../record';
import { loadRules } from '../rulesStore';
import type { BankRule } from '../rules';
import { useFinanceData, useFree } from '../summary';
import { Masked, Num, plain, sentence, shortDate, slot } from './Amounts';
import styles from './CheckSheet.module.css';
import { tFinance } from '@/strings.finance';

/** Announcements wait until typing pauses (A11Y §4: "12,9" after "1", "12" is one announcement). */
const ANNOUNCE_MS = 500;

type Budget = Extract<MoneyRow, { kind: 'budget' }>;

/** The sentence of an answer as a slotted string (amounts are slots, so they can be masked). */
function answerText(
  r: CheckResult,
  money: (m: number) => string,
  income: string,
): { text: string; amounts: string[] } {
  const date = shortDate(r.before.horizon);
  switch (r.answer) {
    case 'today':
      return { text: t.finance.check.fits(slot(0)), amounts: [money(r.todayAfter)] };
    case 'week':
      return { text: t.finance.check.week(slot(0)), amounts: [money(r.weekAfter)] };
    case 'horizon':
      return { text: t.finance.check.horizon(date, slot(0)), amounts: [money(r.freeAfter)] };
    case 'over':
      return { text: t.finance.check.over(date, slot(0)), amounts: [money(r.missingMinor ?? 0)] };
    case 'waiting':
      return r.missingMinor
        ? { text: t.finance.check.waitingOver(slot(0)), amounts: [money(r.missingMinor)] }
        : { text: t.finance.check.waiting(income), amounts: [] };
  }
}

/** The category chip: a menu button ("Lebensmittel, ändern"), not a pressed toggle (A11Y open finding 7). */
function CategoryMenu({
  value,
  options,
  onChange,
}: {
  value: { id: string; name: string };
  options: readonly { id: string; name: string }[];
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (!open) return;
    const items = list.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]');
    const current = [...(items ?? [])].find((el) => el.getAttribute('aria-checked') === 'true');
    (current ?? items?.[0])?.focus();
  }, [open]);
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  const onKey = (e: KeyboardEvent<HTMLUListElement>) => {
    const items = [
      ...(list.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? []),
    ];
    const at = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape') {
      // Closes the menu only, never the dialog around it.
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = (at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items[next]?.focus();
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      items[e.key === 'Home' ? 0 : items.length - 1]?.focus();
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };
  return (
    <div className={styles.catWrap}>
      <button
        ref={button}
        type="button"
        className={styles.chip}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={t.finance.check.chip(value.name)}
        onClick={() => setOpen((o) => !o)}
        data-testid="check-category"
      >
        <span>{value.name}</span>
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </button>
      {open ? (
        <ul
          ref={list}
          id={menuId}
          role="menu"
          aria-label={t.finance.check.categoryMenu}
          className={styles.menu}
          onKeyDown={onKey}
        >
          {options.map((o) => (
            <li key={o.id} role="none">
              <button
                type="button"
                role="menuitemradio"
                aria-checked={o.id === value.id}
                tabIndex={-1}
                className={styles.menuItem}
                onClick={() => {
                  onChange(o.id);
                  close();
                }}
              >
                {o.name}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function CheckSheet({
  open,
  onClose,
  initialCents,
  initialTitle,
  confirmIn = 'card',
}: {
  open: boolean;
  onClose: () => void;
  /** Prefill from `/finance?check=<cents>&title=<text>`. */
  initialCents?: number;
  initialTitle?: string;
  /** Where "Ausgeben und buchen" confirms: the card's capture row, or a toast (the finance page has no row yet). */
  confirmIn?: 'card' | 'toast';
}) {
  return (
    <Dialog open={open} onClose={onClose} title={t.finance.check.title} size="default">
      {open ? (
        <CheckBody
          onClose={onClose}
          initialCents={initialCents}
          initialTitle={initialTitle}
          confirmIn={confirmIn}
        />
      ) : null}
    </Dialog>
  );
}

function CheckBody({
  onClose,
  initialCents,
  initialTitle,
  confirmIn,
}: {
  onClose: () => void;
  initialCents?: number;
  initialTitle?: string;
  confirmIn: 'card' | 'toast';
}) {
  const res = useFree();
  const data = useFinanceData();
  const moneyRows = useMoneyRows();
  const states = useModuleStates();
  // The view's reveal ("Werte ausblenden"): the sheet's own "show" reveals the page or card it was opened from.
  const hide = useValuesMasked();
  const { reveal } = useReveal();
  const toast = useUiStore((s) => s.toast);
  const [amountText, setAmountText] = useState(
    initialCents && initialCents > 0 ? formatMoneyInput(initialCents) : '',
  );
  const [what, setWhat] = useState(initialTitle ?? '');
  const [picked, setPicked] = useState<string | undefined>();
  const [rules, setRules] = useState<BankRule[]>([]);
  const [busy, setBusy] = useState(false);
  const [announced, setAnnounced] = useState('');

  useEffect(() => {
    void loadRules().then(setRules);
  }, []);

  const amountMinor = parseMoney(amountText);
  const amount = amountMinor !== undefined && amountMinor > 0 ? amountMinor : undefined;
  const currency = res?.input.currency ?? mainCurrency();
  const money = (m: number) => formatMoney(m, currency);
  const expense = useMemo(
    () => (data?.categories ?? []).filter((c) => c.kind === 'expense'),
    [data?.categories],
  );
  const guessed = useMemo(
    () =>
      data
        ? guessCategory(what, {
            rules,
            txs: data.txs,
            categoryIds: new Set(expense.map((c) => c.id)),
          })
        : undefined,
    [data, what, rules, expense],
  );
  const categoryId = picked ?? guessed;
  const category = expense.find((c) => c.id === categoryId);
  const budgetsOn = states?.budgets === true;
  const bookmarksOn = states?.bookmarks === true;
  const budget: Budget | undefined = budgetsOn
    ? moneyRows?.rows.find(
        (r): r is Budget =>
          r.kind === 'budget' && r.categoryId === categoryId && r.currency === currency,
      )
    : undefined;
  const result =
    res && amount !== undefined ? checkAfford(res.input, amount, { budget }) : undefined;
  const masked = hide;
  const weights = checkButtons(result?.answer, masked);
  const income = incomeName(
    incomeCategoryName(res?.free.mainIncome?.categoryId, data?.categories ?? []),
    true,
  );
  const line = result ? answerText(result, money, income) : undefined;
  // The live text: what a screen reader hears once typing pauses (A11Y §4); masked amounts read "Betrag ausgeblendet".
  const spoken =
    !result || !line
      ? ''
      : masked
        ? t.finance.check.hiddenAnswer
        : plain(line.text, line.amounts, false);
  useEffect(() => {
    const id = setTimeout(() => setAnnounced(spoken), ANNOUNCE_MS);
    return () => clearTimeout(id);
  }, [spoken]);

  if (!res || !data) return null;
  const noAccount = res.free.state === 'noAccount';
  const until = shortDate(res.free.horizon);

  async function spend() {
    if (amount === undefined || busy || !data) return;
    setBusy(true);
    const created = await recordExpense({
      accounts: data.accounts,
      currency,
      amountMinor: amount,
      payee: what.trim() || undefined,
      categoryId: category?.id,
    });
    setBusy(false);
    if (!created) return;
    const text = `${amountText}${what.trim() ? ` ${what.trim()}` : ''}`;
    if (confirmIn === 'card') useCardConfirmation.getState().hand({ ...created, text });
    else
      toast(
        category
          ? plain(tFinance.capture.done(slot(0), category.name), [money(amount)], hide)
          : plain(tFinance.capture.doneBare(slot(0)), [money(amount)], hide),
        created.undoId !== undefined
          ? {
              label: t.ui.undo,
              run: () =>
                void undoEntry(created.undoId!).then((ok) => !ok && toast(t.ui.undoFailed)),
            }
          : undefined,
        'check',
      );
    onClose();
  }

  async function think() {
    if (amount === undefined || busy) return;
    setBusy(true);
    // Bookmarks stores the item, sets its Bedenkzeit and shows the toast itself (it created the item).
    await whenServicesSettled();
    await bus.emit('bookmark.requested', {
      title: what.trim() || amountText.trim(),
      kind: 'buy',
      priceCents: amount,
    });
    onClose();
  }

  const value = (m: number, opts: { minus?: boolean } = {}) =>
    masked ? (
      <Masked />
    ) : opts.minus && m < 0 ? (
      <Num>
        <span className="sr-only">{t.finance.check.srMinus} </span>
        <span aria-hidden="true">{money(m)}</span>
        <span className="sr-only">{money(-m)}</span>
      </Num>
    ) : (
      <Num>{money(m)}</Num>
    );

  const goalLink =
    result?.answer === 'over' && budgetsOn && amount !== undefined
      ? `/budgets?tab=goals&new=1&target=${amount}${what.trim() ? `&name=${encodeURIComponent(what.trim())}` : ''}`
      : undefined;

  return (
    <div className={styles.body} data-testid="check-sheet" data-answer={result?.answer ?? ''}>
      <div className={styles.amount}>
        <TextField
          label={t.finance.check.amount}
          inputMode="decimal"
          autoComplete="off"
          suffix="€"
          value={amountText}
          onChange={(e) => setAmountText(e.target.value)}
          data-autofocus
          data-testid="check-amount"
        />
      </div>
      <TextField
        label={t.finance.check.what}
        value={what}
        autoComplete="off"
        onChange={(e) => {
          setWhat(e.target.value);
        }}
        data-testid="check-what"
      />
      {category ? (
        <CategoryMenu
          value={category}
          options={expense.map((c) => ({ id: c.id, name: c.name }))}
          onChange={setPicked}
        />
      ) : null}
      {/* The polite region exists from the start; it speaks the sentence once typing pauses (A11Y §4). */}
      <p className="sr-only" aria-live="polite" aria-atomic="true" data-testid="check-region">
        {announced}
      </p>
      {noAccount ? (
        <p className={styles.sentence}>{t.finance.card.empty}</p>
      ) : !result || !line ? (
        <p className={styles.prompt}>{t.finance.check.prompt}</p>
      ) : masked ? (
        <p className={styles.sentence}>
          <button
            type="button"
            className={styles.reveal}
            onClick={reveal}
            data-testid="check-hidden"
          >
            {t.finance.check.hiddenAnswer}
          </button>
        </p>
      ) : (
        // The live region above speaks it; this is its picture (no second reading in browse mode).
        <p className={styles.sentence} aria-hidden="true" data-testid="check-sentence">
          {sentence(line.text, line.amounts, false)}
        </p>
      )}
      {result ? (
        <dl className={styles.rows} data-testid="check-rows">
          {result.answer === 'waiting' ? (
            <div className={styles.row}>
              <dt>{t.finance.check.rowWaiting}</dt>
              <dd>{value(result.stillAfter ?? 0)}</dd>
            </div>
          ) : result.answer === 'over' ? (
            <div className={styles.row}>
              <dt>{t.finance.check.rowUntil(until)}</dt>
              <dd>{value(result.freeAfter, { minus: true })}</dd>
            </div>
          ) : (
            <>
              <div className={styles.row}>
                <dt>{t.finance.check.rowToday}</dt>
                <dd>{value(result.todayAfter)}</dd>
              </div>
              <div className={styles.row}>
                <dt>{t.finance.check.rowWeek}</dt>
                <dd>{value(result.weekAfter)}</dd>
              </div>
              <div className={styles.row}>
                <dt>{t.finance.check.rowUntil(until)}</dt>
                <dd>{value(result.freeAfter)}</dd>
              </div>
            </>
          )}
          {result.budgetAfterMinor !== undefined && budget && result.answer !== 'over' ? (
            <div className={styles.row}>
              <dt>{t.finance.check.rowBudget(budget.title)}</dt>
              <dd>
                {masked ? (
                  <Masked />
                ) : result.budgetAfterMinor < 0 ? (
                  <span className={styles.warn}>
                    <Num>{t.finance.check.rowBudgetOver(money(-result.budgetAfterMinor))}</Num>
                  </span>
                ) : (
                  <Num>{money(result.budgetAfterMinor)}</Num>
                )}
              </dd>
            </div>
          ) : null}
        </dl>
      ) : null}
      <div className={styles.buttons}>
        <Button
          className={styles.full}
          variant={weights.spend}
          disabled={amount === undefined || noAccount || busy}
          onClick={() => void spend()}
          data-testid="check-spend"
        >
          {t.finance.check.spend}
        </Button>
        {bookmarksOn ? (
          <Button
            className={styles.full}
            variant={weights.think}
            disabled={amount === undefined || busy}
            onClick={() => void think()}
            data-testid="check-think"
          >
            {t.finance.check.think}
          </Button>
        ) : null}
        <Button
          className={styles.full}
          variant={weights.close}
          onClick={onClose}
          data-testid="check-close"
        >
          {t.actions.close}
        </Button>
      </div>
      {goalLink ? (
        <Link to={goalLink} className={styles.goal} onClick={onClose} data-testid="check-goal">
          {t.finance.check.asGoal}
        </Link>
      ) : null}
    </div>
  );
}
