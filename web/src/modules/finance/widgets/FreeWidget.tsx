/**
 * The card "Geld" (finance & saving, direction A; mockups `p2-card`, `p3-card-states`): "Noch frei" for today, the
 * week or until the next income, one line that says what it means, recording in one grip, and the budget and goal
 * rows Budgets contributes. Every figure comes from `free.ts` through `useFree()`.
 */
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useValuesMasked } from '@/core/focus/reveal';
import { useMoneyRows } from '@/core/modules/contributions';
import { getPlatform } from '@/core/platform';
import { useSettings } from '@/core/settings/settings';
import type { MoneyNotice } from '@/core/modules/types';
import { formatMoney } from '@/core/money';
import { today } from '@/core/time/dates';
import { t } from '@/strings';
import { Button, Segmented, Skeleton, useWidgetSize, WidgetBody } from '@/ui';
import { incomeCategoryName, incomeName } from '../incomeName';
import { useFinanceData, useFree } from '../summary';
import { AccountEditor, TransactionEditor } from '../components/Editors';
import { asksForBalance, balanceAccountId } from '../emptyHead';
import { CaptureRow } from '../components/CaptureRow';
import { CheckSheet } from '../components/CheckSheet';
import { CHECK_READY } from '../flags';
import { settings as moduleSettings, settingsSchema, type FinanceSettings } from '../settings';
import { FormulaSheet } from '../components/FormulaSheet';
import { IncomeNote } from '../components/IncomeNote';
import { plain, sentence, shortDate } from '../components/Amounts';
import { figureText, FreeFigure, freeLine, MoneyRowItem } from '../components/FreeParts';
import { setFreeView, useFreeView, type FreeView } from '../freeView';
import styles from './FreeWidget.module.css';
import { tFinance } from '@/strings.finance';

/** Package 5: the line to the waiting payment suggestions, in its own chunk (Android APK only). */
const SuggestionLine = lazy(() => import('../notes/CardLine'));

export { FREE_VIEW_KEY } from '../freeView';

/**
 * A module's line on the card (Budgets' proposal and rest, hand-off 03): plain text on load, its buttons a group named
 * by the sentence. A confirmation (`done`) is spoken once in the card's region and takes the focus to its first button.
 */
/** Confirmations already spoken (this run of the app). */
const announcedNotices = new Set<string>();

export function NoticeLine({
  notice,
  hide,
  announce,
}: {
  notice: MoneyNotice;
  hide: boolean;
  announce: (text: string) => void;
}) {
  const navigate = useNavigate();
  const acts = useRef<HTMLSpanElement>(null);
  const amounts = notice.amounts ?? [];
  const masked = hide && notice.hiddenText !== undefined;
  const words = masked ? notice.hiddenText! : plain(notice.text, amounts, hide);
  useEffect(() => {
    // Once per confirmation: coming back to the overview neither speaks it again nor moves the focus.
    if (!notice.done || announcedNotices.has(notice.id)) return;
    announcedNotices.add(notice.id);
    announce(words);
    acts.current?.querySelector('button')?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per confirmation (its id); `words` and `announce` are read at that render
  }, [notice.id]);
  return (
    <div className={styles.payNote} data-testid="free-notice" data-notice={notice.id}>
      <span className={styles.payText}>
        {masked ? notice.hiddenText : sentence(notice.text, amounts, hide)}
      </span>
      <span ref={acts} className={styles.payActs} role="group" aria-label={words}>
        {notice.actions.slice(0, 3).map((a, i) => (
          <Button
            key={i}
            size="sm"
            variant={a.variant === 'primary' ? 'secondary' : a.variant}
            onClick={() =>
              void a.run().then(() => {
                if (a.to) void navigate(a.to);
              })
            }
          >
            {a.label}
          </Button>
        ))}
      </span>
    </div>
  );
}

export default function FreeWidget() {
  const res = useFree();
  const data = useFinanceData();
  const rows = useMoneyRows();
  const hide = useValuesMasked();
  const size = useWidgetSize();
  const day = today();
  const view = useFreeView();
  const [sheet, setSheet] = useState(false);
  const [check, setCheck] = useState(false);
  const [prefs] = useSettings(
    'module.finance',
    settingsSchema,
    moduleSettings.defaults as FinanceSettings,
  );
  const checkOn = CHECK_READY && prefs?.checkOnCard !== false;
  // By id: the booking may not be in this render's data yet ("Ändern" right after "Ist da" or recording).
  const [editingId, setEditingId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const switchBox = useRef<HTMLDivElement>(null);
  const [focusSwitch, setFocusSwitch] = useState(false);
  const [balanceOpen, setBalanceOpen] = useState(false);
  // Once a balance is saved the question and its button go: the focus moves to the view switch, never to <body>.
  const asking = !!res && asksForBalance(res.free);
  const wasAsking = useRef(asking);
  useEffect(() => {
    // While loading nothing is known; only a focus lost with the button moves (a sync never does).
    if (!res) return;
    if (
      wasAsking.current &&
      !asking &&
      (!document.activeElement || document.activeElement === document.body)
    )
      setFocusSwitch(true);
    wasAsking.current = asking;
  }, [asking, res]);

  useEffect(() => {
    if (!focusSwitch) return;
    const el = switchBox.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (el) {
      el.focus();
      setFocusSwitch(false);
    }
  }, [focusSwitch, res]);

  if (!res || !data) return <Skeleton width="60%" height="2rem" />;
  const { free, input } = res;
  const currency = input.currency;
  const money = (m: number) => formatMoney(m, currency);

  // One live region per surface, in the DOM before its first message (A11Y "Applies everywhere").
  const region = (
    <p className="sr-only" aria-live="polite" data-testid="free-region">
      {message}
    </p>
  );

  if (free.state === 'noAccount')
    return (
      // The shared empty state: one sentence and one action, a link to the accounts tab.
      <WidgetBody
        loading={false}
        isEmpty
        empty={t.finance.card.empty}
        emptyAction={{ label: t.finance.card.emptyAction, to: '/finance?tab=accounts' }}
      >
        {null}
      </WidgetBody>
    );

  if (asking) {
    // QA 8 G1: no balance entered yet – one sentence and "Kontostand eintragen" instead of "67,20 € fehlen".
    const id = balanceAccountId(free, data.txs);
    const first = data.accounts.find((a) => a.id === id) ?? null;
    return (
      <div className={styles.card} data-testid="free-card" data-state="noBalance">
        <div className={styles.freeHead}>
          <span className={styles.kpiLabel}>{t.finance.free.label}</span>
        </div>
        <p className={styles.meta} data-testid="free-no-balance">
          {t.finance.card.noBalance}
        </p>
        <div>
          <Button
            variant="primary"
            onClick={() => setBalanceOpen(true)}
            data-testid="free-set-balance"
          >
            {t.finance.card.noBalanceAction}
          </Button>
        </div>
        <hr className={styles.hair} />
        <CaptureRow
          data={data}
          currency={currency}
          hide={hide}
          announce={setMessage}
          onEdit={setEditingId}
          submitVariant="secondary"
        />
        {region}
        <AccountEditor
          target={balanceOpen ? first : null}
          onClose={() => setBalanceOpen(false)}
          focusBalance
        />
        <TransactionEditor
          target={editingId ? (data.txs.find((x) => x.id === editingId) ?? null) : null}
          data={data}
          onClose={() => setEditingId(null)}
        />
      </div>
    );
  }

  const income = incomeName(incomeCategoryName(free.mainIncome?.categoryId, data.categories), true);
  const waiting = free.state === 'waiting';
  const until = shortDate(free.horizon);
  const line = freeLine(free, view, income, money);
  const allRows = (rows?.rows ?? []).filter((r) => r.currency === currency);
  const nBudgets = size === 's' ? 0 : size === 'l' ? 4 : 2;
  const nGoals = size === 's' ? 0 : size === 'l' ? 2 : 1;
  const shown = [
    ...allRows.filter((r) => r.kind === 'budget').slice(0, nBudgets),
    ...allRows.filter((r) => r.kind === 'goal').slice(0, nGoals),
  ];

  function choose(next: FreeView) {
    void setFreeView(next);
    const label =
      next === 'today'
        ? t.finance.free.today
        : next === 'week'
          ? t.finance.free.week
          : t.finance.free.until(until);
    setMessage(
      t.finance.free.srSwitched(
        label,
        hide ? tFinance.sr.hiddenAmount : figureText(free, next, money).text,
      ),
    );
  }

  const labelId = 'free-label';
  return (
    <div className={styles.card} data-testid="free-card" data-state={free.state}>
      {waiting && free.mainIncome ? (
        <IncomeNote
          root={free.mainIncome.root}
          due={free.mainIncome.due}
          amountMinor={free.mainIncome.amountMinor}
          currency={currency}
          income={income}
          onSettled={() => setFocusSwitch(true)}
          onEdit={setEditingId}
        />
      ) : null}
      <div className={styles.freeHead}>
        <span className={styles.kpiLabel} id={labelId}>
          {waiting ? t.finance.free.waitingLabel : t.finance.free.label}
        </span>
        {waiting ? null : (
          <div ref={switchBox} className={styles.seg}>
            <Segmented
              label={t.finance.free.periodGroup}
              value={view}
              options={[
                { value: 'today', label: t.finance.free.today },
                { value: 'week', label: t.finance.free.week },
                { value: 'until', label: t.finance.free.until(until) },
              ]}
              onChange={choose}
            />
          </div>
        )}
      </div>
      <div role="group" aria-labelledby={labelId} className={styles.figureBox}>
        <FreeFigure free={free} view={view} income={income} money={money} />
      </div>
      <p className={styles.meta} data-testid="free-line">
        {sentence(line.text, line.amounts, hide)}
      </p>
      <p className={styles.howRow}>
        <button
          type="button"
          className={styles.linkButton}
          onClick={() => setSheet(true)}
          data-testid="free-how"
        >
          {t.finance.card.howLink}
        </button>
      </p>
      <hr className={styles.hair} />
      <CaptureRow
        data={data}
        currency={currency}
        hide={hide}
        announce={setMessage}
        onEdit={setEditingId}
        extra={
          checkOn ? (
            <Button variant="ghost" onClick={() => setCheck(true)} data-testid="free-check">
              {t.finance.check.title}
            </Button>
          ) : undefined
        }
      />
      {(rows?.notices ?? []).map((n) => (
        <NoticeLine key={n.id} notice={n} hide={hide} announce={setMessage} />
      ))}
      {/* Package 5: one line to the waiting payment suggestions; loaded on its own, nothing while none waits. */}
      {getPlatform().paymentNotes?.supported ? (
        <Suspense fallback={null}>
          <SuggestionLine txs={data.txs} currency={currency} className={styles.meta} />
        </Suspense>
      ) : null}
      {shown.length > 0 ? (
        <ul
          className={`${styles.rows} ${size === 'l' ? styles.rowsWide : ''}`}
          data-testid="free-rows"
        >
          {shown.map((r) => (
            <MoneyRowItem key={r.key} row={r} hide={hide} money={formatMoney} />
          ))}
        </ul>
      ) : null}
      {region}
      {sheet ? (
        <FormulaSheet
          open
          onClose={() => setSheet(false)}
          free={free}
          data={data}
          currency={currency}
          hide={hide}
          income={income}
          goals={allRows}
          today={day}
        />
      ) : null}
      <CheckSheet open={check} onClose={() => setCheck(false)} />
      <TransactionEditor
        target={editingId ? (data.txs.find((x) => x.id === editingId) ?? null) : null}
        data={data}
        onClose={() => setEditingId(null)}
      />
    </div>
  );
}
