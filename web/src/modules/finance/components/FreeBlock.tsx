/**
 * The block "Noch frei" on top of the tab "Monat" (hand-off 06, CONCEPT §7): the figure of the view the head's switch
 * shows (the same `_meta` key as the card), the line of COPY §1, recording in one grip and "Geht das?". It has no switch
 * of its own: one switch per page (A11Y §9). Every figure comes from the one `useFree()` result, as on the card.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useValuesMasked } from '@/core/focus/reveal';
import { formatMoney } from '@/core/money';
import { useSettings } from '@/core/settings/settings';
import { t } from '@/strings';
import { Button, Card } from '@/ui';
import { asksForBalance, balanceAccountId } from '../emptyHead';
import { CHECK_READY } from '../flags';
import type { FreeInput, FreeResult } from '../free';
import { useFreeView, type FreeView } from '../freeView';
import { incomeCategoryName, incomeName } from '../incomeName';
import { settings as moduleSettings, settingsSchema, type FinanceSettings } from '../settings';
import type { FinanceData } from '../types';
import { sentence, shortDate } from './Amounts';
import { CaptureRow } from './CaptureRow';
import { CheckSheet } from './CheckSheet';
import { AccountEditor, TransactionEditor, type AccountTarget } from './Editors';
import { FreeFigure, freeLine } from './FreeParts';
import { IncomeNote } from './IncomeNote';
import cardStyles from '../widgets/FreeWidget.module.css';
import styles from './pageBlocks.module.css';
import { tFinance } from '@/strings.finance';

/** The visible name of a view ("Heute", "Woche", "bis 1. Dez."). */
export function freeViewLabel(free: FreeResult, view: FreeView): string {
  if (free.state === 'waiting') return t.finance.free.waitingLabel;
  return view === 'today'
    ? t.finance.free.today
    : view === 'week'
      ? t.finance.free.week
      : t.finance.free.until(shortDate(free.horizon));
}

export function FreeBlock({
  res,
  data,
  viewSwitch,
}: {
  res: { input: FreeInput; free: FreeResult };
  data: FinanceData;
  /** The page's one switch (Heute/Woche/bis …): it stands in this block, never in the head's figure (QA 7 K3). */
  viewSwitch?: ReactNode;
}) {
  const hide = useValuesMasked();
  const view = useFreeView();
  const [message, setMessage] = useState('');
  const [check, setCheck] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [account, setAccount] = useState<AccountTarget>(null);
  // After "Ist da" the note and its button go: the focus moves to the page's switch, else to the block's title.
  const [settled, setSettled] = useState(0);
  const handled = useRef(0);
  const title = useRef<HTMLHeadingElement>(null);
  const [prefs] = useSettings(
    'module.finance',
    settingsSchema,
    moduleSettings.defaults as FinanceSettings,
  );
  const { free, input } = res;
  useEffect(() => {
    if (settled === handled.current || free.state === 'waiting') return;
    handled.current = settled;
    const pressed = document.querySelector<HTMLElement>('[data-free-switch] [aria-pressed="true"]');
    (pressed ?? title.current)?.focus();
  }, [settled, free.state]);
  // Once a balance is saved the question goes, and its button with it: the focus moves to the block's title, never
  // to <body> (A11Y §3).
  const asking = asksForBalance(free);
  const wasAsking = useRef(asking);
  useEffect(() => {
    // Only when the focus was lost with the button (a sync landing elsewhere never moves it).
    if (
      wasAsking.current &&
      !asking &&
      (!document.activeElement || document.activeElement === document.body)
    )
      title.current?.focus();
    wasAsking.current = asking;
  }, [asking]);
  const currency = input.currency;
  const money = (m: number) => formatMoney(m, currency);

  if (free.state === 'noAccount')
    return (
      <Card data-testid="free-block" data-state={free.state}>
        <h2 className={styles.blockH}>{tFinance.page.freeBlock}</h2>
        <p className={cardStyles.meta}>{t.finance.card.empty}</p>
        <div>
          <Button variant="primary" onClick={() => setAccount({ draft: true, order: 0 })}>
            {t.finance.card.emptyAction}
          </Button>
        </div>
        {account ? <AccountEditor target={account} onClose={() => setAccount(null)} /> : null}
      </Card>
    );

  if (asking) {
    // QA 8 G1: no balance entered yet – one sentence and "Kontostand eintragen" instead of a figure that only says
    // "fehlen". Recording stays: what is booked now counts once the balance is in.
    const id = balanceAccountId(free, data.txs);
    const first = data.accounts.find((a) => a.id === id) ?? null;
    return (
      <Card data-testid="free-block" data-state="noBalance">
        <div className={cardStyles.card}>
          <h2 className={styles.blockH} id="free-block-title" ref={title} tabIndex={-1}>
            {tFinance.page.freeBlock}
          </h2>
          <p className={cardStyles.meta} data-testid="free-no-balance">
            {t.finance.card.noBalance}
          </p>
          <div>
            <Button
              variant="primary"
              onClick={() => first && setAccount(first)}
              data-testid="free-set-balance"
            >
              {t.finance.card.noBalanceAction}
            </Button>
          </div>
          <hr className={cardStyles.hair} />
          <CaptureRow
            data={data}
            currency={currency}
            hide={hide}
            announce={setMessage}
            onEdit={setEditingId}
            submitVariant="secondary"
          />
          <p className="sr-only" aria-live="polite" data-testid="free-region">
            {message}
          </p>
        </div>
        {account ? (
          <AccountEditor target={account} onClose={() => setAccount(null)} focusBalance />
        ) : null}
        {editingId ? (
          <TransactionEditor
            target={data.txs.find((x) => x.id === editingId) ?? null}
            data={data}
            onClose={() => setEditingId(null)}
          />
        ) : null}
      </Card>
    );
  }

  const income = incomeName(incomeCategoryName(free.mainIncome?.categoryId, data.categories), true);
  const waiting = free.state === 'waiting';
  const line = freeLine(free, view, income, money);
  const checkOn = CHECK_READY && prefs?.checkOnCard !== false;

  return (
    <Card data-testid="free-block" data-state={free.state}>
      <div className={cardStyles.card}>
        {waiting && free.mainIncome ? (
          <IncomeNote
            root={free.mainIncome.root}
            due={free.mainIncome.due}
            amountMinor={free.mainIncome.amountMinor}
            currency={currency}
            income={income}
            onSettled={() => setSettled((n) => n + 1)}
            onEdit={setEditingId}
          />
        ) : null}
        <div className={cardStyles.freeHead}>
          <h2 className={styles.blockH} id="free-block-title" ref={title} tabIndex={-1}>
            {waiting ? t.finance.free.waitingLabel : tFinance.page.freeBlock}
          </h2>
          {waiting ? null : viewSwitch ? (
            <div className={cardStyles.seg}>{viewSwitch}</div>
          ) : (
            <span className={cardStyles.kpiLabel} aria-hidden="true" data-testid="free-block-view">
              {freeViewLabel(free, view)}
            </span>
          )}
        </div>
        <div role="group" aria-labelledby="free-block-title" className={cardStyles.figureBox}>
          <FreeFigure free={free} view={view} income={income} money={money} />
        </div>
        <p className={cardStyles.meta} data-testid="free-line">
          {sentence(line.text, line.amounts, hide)}
        </p>
        <hr className={cardStyles.hair} />
        <CaptureRow
          data={data}
          currency={currency}
          hide={hide}
          announce={setMessage}
          onEdit={setEditingId}
          // One filled action per screen: the page's is "Buchung eintragen" in the head.
          submitVariant="secondary"
          extra={
            checkOn ? (
              <Button variant="ghost" onClick={() => setCheck(true)} data-testid="free-check">
                {t.finance.check.title}
              </Button>
            ) : undefined
          }
        />
        {/* The block's live region, in the DOM before its first message (A11Y "Applies everywhere"). */}
        <p className="sr-only" aria-live="polite" data-testid="free-region">
          {message}
        </p>
      </div>
      {/* Mounted only while open: the page renders this block on every visit. */}
      {check ? <CheckSheet open onClose={() => setCheck(false)} /> : null}
      {editingId ? (
        <TransactionEditor
          target={data.txs.find((x) => x.id === editingId) ?? null}
          data={data}
          onClose={() => setEditingId(null)}
        />
      ) : null}
    </Card>
  );
}
