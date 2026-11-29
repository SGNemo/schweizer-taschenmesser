/**
 * The card "Geld" (finance & saving, direction A; mockups `p2-card`, `p3-card-states`): "Noch frei" for today, the
 * week or until the next income, one line that says what it means, recording in one grip, and the budget and goal
 * rows Budgets contributes. Every figure comes from `free.ts` through `useFree()`.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { getMeta, setMeta } from '@/core/db/metaKv';
import { useHideValues } from '@/core/focus/hideValues';
import { useMoneyRows } from '@/core/modules/contributions';
import { getPlatform } from '@/core/platform';
import { useSettings } from '@/core/settings/settings';
import type { MoneyNotice, MoneyRow } from '@/core/modules/types';
import { formatMoney } from '@/core/money';
import { addDaysStr, today } from '@/core/time/dates';
import { t } from '@/strings';
import {
  Button,
  Icon,
  Progress,
  SensitiveValue,
  Segmented,
  Skeleton,
  useWidgetSize,
  WidgetBody,
} from '@/ui';
import type { FreeResult } from '../free';
import { incomeCategoryName, incomeName } from '../incomeName';
import { useFinanceData, useFree } from '../summary';
import { TransactionEditor } from '../components/Editors';
import { CaptureRow } from '../components/CaptureRow';
import { CheckSheet } from '../components/CheckSheet';
import { CHECK_READY } from '../flags';
import { settings as moduleSettings, settingsSchema, type FinanceSettings } from '../settings';
import { FormulaSheet } from '../components/FormulaSheet';
import { IncomeNote } from '../components/IncomeNote';
import { Masked, Num, plain, sentence, shortDate, slot, weekdayDate } from '../components/Amounts';
import styles from './FreeWidget.module.css';

/** Package 5: the line to the waiting payment suggestions, in its own chunk (Android APK only). */
const SuggestionLine = lazy(() => import('../notes/CardLine'));

export const FREE_VIEW_KEY = 'finance.freeView';
type View = 'today' | 'week' | 'until';

/** The line under the figure (COPY §1), as a slotted string and its amounts. */
export function freeLine(
  free: FreeResult,
  income: string,
  money: (m: number) => string,
): { text: string; amounts: string[] } {
  const horizon = shortDate(free.horizon);
  if (free.state === 'waiting') return { text: t.finance.free.lineWaiting, amounts: [] };
  if (free.state === 'belowZero')
    return { text: t.finance.free.lineBelow(horizon, slot(0)), amounts: [money(-free.freeMinor)] };
  if (free.state === 'zero') return { text: t.finance.free.lineZero(horizon), amounts: [] };
  if (free.state === 'todayUsedUp') {
    if (free.weekMinor > 0)
      return { text: t.finance.free.lineUsedUp(slot(0)), amounts: [money(free.weekMinor)] };
    return {
      text: t.finance.free.lineUsedUpWeekEnd(weekdayDate(addDaysStr(today(), 1))),
      amounts: [],
    };
  }
  if (free.lastDay)
    return free.noIncome
      ? { text: t.finance.free.lineLastDayNoIncome(slot(0)), amounts: [money(free.freeMinor)] }
      : { text: t.finance.free.lineLastDay(income, slot(0)), amounts: [money(free.freeMinor)] };
  if (free.noIncome)
    return {
      text: t.finance.free.lineNoIncome(slot(0), free.days),
      amounts: [money(free.freeMinor)],
    };
  return {
    text: t.finance.free.lineIncome(income, shortDate(free.mainIncome!.due), slot(0), free.days),
    amounts: [money(free.freeMinor)],
  };
}

function RowBar({
  value,
  max,
  hide,
  tone,
}: {
  value: number;
  max: number;
  hide: boolean;
  tone?: 'warning';
}) {
  // A bar never tells more than the masked text beside it: an empty track while hidden (CONCEPT §8).
  return (
    <span className={styles.rowBar} aria-hidden="true">
      <Progress thin value={hide ? 0 : value} max={max} label="" tone={hide ? undefined : tone} />
    </span>
  );
}

function MoneyRowItem({
  row,
  hide,
  money,
}: {
  row: MoneyRow;
  hide: boolean;
  money: (m: number, c: string) => string;
}) {
  if (row.kind === 'goal')
    return (
      <li>
        <Link to={row.to} className={`${styles.row} ${styles.goalRow}`}>
          <span className={styles.rowText}>
            <span className={styles.rowName}>
              <Icon name="target" size={16} />
              <span className={styles.nm}>{row.title}</span>
            </span>
            <span className={styles.rowMeta}>
              {hide ? (
                <Masked />
              ) : (
                <Num>
                  {t.finance.card.goal(
                    money(row.savedMinor, row.currency),
                    money(row.targetMinor, row.currency),
                  )}
                </Num>
              )}
            </span>
          </span>
          <RowBar value={row.savedMinor} max={row.targetMinor} hide={hide} />
        </Link>
      </li>
    );
  const over = row.tone === 'over';
  return (
    <li>
      <Link to={row.to} className={styles.row}>
        <span className={styles.rowText}>
          <span className={styles.rowName}>
            <span className={styles.nm}>{row.title}</span>
          </span>
          <span className={styles.rowMeta}>
            <span aria-hidden="true">· </span>
            <span className="sr-only">, </span>
            {over ? (
              hide ? (
                <Masked />
              ) : (
                <span className={styles.warnText}>
                  {sentence(
                    t.finance.card.over(slot(0)),
                    [money(-row.remainingMinor, row.currency)],
                    false,
                  )}
                </span>
              )
            ) : (
              <>
                {sentence(
                  t.finance.card.left(slot(0)),
                  [money(row.remainingMinor, row.currency)],
                  hide,
                )}
                {row.tone === 'warn' && !hide ? (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="sr-only">, </span>
                    <span className={styles.warnText}>{t.budgets.almostUsed}</span>
                  </>
                ) : null}
              </>
            )}
          </span>
        </span>
        <RowBar
          value={Math.min(row.spentMinor, row.limitMinor)}
          max={row.limitMinor}
          hide={hide}
          tone={row.tone === 'ok' ? undefined : 'warning'}
        />
      </Link>
    </li>
  );
}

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
    // Once per confirmation (its id), not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
  const hide = useHideValues();
  const size = useWidgetSize();
  const day = today();
  const stored = useLiveQuery(() => getMeta<View>(FREE_VIEW_KEY), []);
  const view: View = stored ?? 'today';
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

  const income = incomeName(incomeCategoryName(free.mainIncome?.categoryId, data.categories), true);
  const waiting = free.state === 'waiting';
  const figureMinor = waiting
    ? (free.stillThereMinor ?? 0)
    : view === 'today'
      ? free.todayMinor
      : view === 'week'
        ? free.weekMinor
        : free.freeMinor;
  const until = shortDate(free.horizon);
  const periodWord =
    view === 'today'
      ? t.finance.free.srPeriodToday
      : view === 'week'
        ? t.finance.free.srPeriodWeek
        : t.finance.free.srPeriodUntil(until);
  const line = freeLine(free, income, money);
  const allRows = (rows?.rows ?? []).filter((r) => r.currency === currency);
  const nBudgets = size === 's' ? 0 : size === 'l' ? 4 : 2;
  const nGoals = size === 's' ? 0 : size === 'l' ? 2 : 1;
  const shown = [
    ...allRows.filter((r) => r.kind === 'budget').slice(0, nBudgets),
    ...allRows.filter((r) => r.kind === 'goal').slice(0, nGoals),
  ];

  function choose(next: View) {
    void setMeta(FREE_VIEW_KEY, next);
    const m =
      next === 'today' ? free.todayMinor : next === 'week' ? free.weekMinor : free.freeMinor;
    const label =
      next === 'today'
        ? t.finance.free.today
        : next === 'week'
          ? t.finance.free.week
          : t.finance.free.until(until);
    setMessage(t.finance.free.srSwitched(label, hide ? t.finance.sr.hiddenAmount : money(m)));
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
        {hide ? (
          <SensitiveValue>
            <p className={styles.figure}>{money(figureMinor)}</p>
          </SensitiveValue>
        ) : (
          <p className={styles.figure} data-testid="free-figure">
            <span className="sr-only">
              {waiting
                ? t.finance.free.srWaiting(money(figureMinor), income)
                : t.finance.free.srFigure(periodWord, money(figureMinor))}
            </span>
            <span aria-hidden="true">{money(figureMinor)}</span>
          </p>
        )}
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
