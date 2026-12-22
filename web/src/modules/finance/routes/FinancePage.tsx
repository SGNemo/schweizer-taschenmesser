import { NowStrip } from '@/core/modules/NowStrip';
import { useMoneyRows } from '@/core/modules/contributions';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useModuleStates } from '@/core/modules/activation';
import { useAdvanced } from '@/core/settings/comfort';
import { mainCurrency } from '@/core/money';
import { formatMonth, addMonthsToMonth, monthOf, today } from '@/core/time/dates';
import { YearView } from '../components/YearView';
import { t } from '@/strings';
import {
  Button,
  Icon,
  useMediaQuery,
  IconButton,
  PageAction,
  PageHeader,
  Segmented,
  SplitView,
  Tabs,
  useAdvancedMenuItem,
  useOpenParam,
  useSplitView,
  SectionTitle,
} from '@/ui';
import { TransactionEditor, type TransactionTarget } from '../components/Editors';
import { OverviewTab } from '../components/OverviewTab';
import { NetWorthTab } from '../components/NetWorthTab';
import { netWorthSeries } from '../netWorth';
import { AccountsTab, CategoriesTab, TransactionsTab } from '../components/Tabs';
import { DEFAULT_CATEGORY_IDS, ensureDefaults, transactionRepo } from '../repo';
import { asksForBalance, headFigureHasNoBase } from '../emptyHead';
import { totalBalance, useFree, useFinanceData } from '../summary';
import { formatMoney } from '@/core/money';
import { TransactionDetail } from '../components/TransactionDetail';
import { CheckSheet } from '../components/CheckSheet';
import { CHECK_READY } from '../flags';
import type { Stored } from '@/core/db/types';
import type { Transaction } from '../schema';
import { CurrencyContext } from '../currency';
import { currenciesOf, filterByCurrency } from '../logic';
import { HeroFigure, HeroSlot } from '@/ui/identity';
import { StartDataMenu } from '@/core/importer/StartDataMenu';
import { addBankFile } from '../intake/line';
import { useValuesMasked } from '@/core/focus/reveal';
import { PHONE_QUERY } from '@/ui/Patterns';
import { setFreeView, useFreeView, type FreeView } from '../freeView';
import { figureText } from '../components/FreeParts';
import { FreeBlock, freeViewLabel } from '../components/FreeBlock';
import { shortDate } from '../components/Amounts';
import blocks from '../components/pageBlocks.module.css';
import { showPwaRefusal, takePwaShare } from '../intake/shared';
import { ImportLines } from '../intake/ImportLine';
import { SuggestionGroup } from '../notes/SuggestionGroup';
import { useImportLines } from '../intake/lineStore';
import styles from './finance.module.css';
import { tFinance } from '@/strings.finance';

const TABS = ['overview', 'transactions', 'trend', 'accounts', 'categories'] as const;
type Tab = (typeof TABS)[number];
const MONTH_RE = /^\d{4}-\d{2}$/;

export default function FinancePage() {
  const data = useFinanceData();
  const [params, setParams] = useSearchParams();
  const [target, setTarget] = useState<TransactionTarget>(null);
  useOpenParam((id) => transactionRepo.get(id), setTarget);
  const wideScreen = useSplitView();
  // Master–detail (layout `split`): on a wide page a booking opens in the panel beside the list, below that width
  // in its dialog (a sheet on the phone).
  const [picked, setPicked] = useState<{ id: string } | null>(null);
  const advancedItem = useAdvancedMenuItem('finance');
  // "Als CSV exportieren" (G7): an entry of the page's "⋯" menu on "Buchungen", no button row of its own; it exports
  // what the list shows, so the list hands over its export.
  const exportRun = useRef<(() => Promise<void>) | null>(null);
  const [canExport, setCanExport] = useState(false);
  const takeExport = useCallback((run: (() => Promise<void>) | null) => {
    exportRun.current = run;
    setCanExport(run !== null);
  }, []);

  useEffect(() => {
    void ensureDefaults();
  }, []);

  // Leaving the finance page with a file waiting: its line says "Noch nicht übernommen." when it is seen again.
  useEffect(() => () => useImportLines.getState().leave(), []);

  // A bank file dropped anywhere on the page (HTML5 only, no file-system right) becomes an import line on "Buchungen".
  const [dragging, setDragging] = useState(false);
  const toTransactions = useRef<() => void>(() => {});
  useEffect(() => {
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');
    let depth = 0;
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth++;
      setDragging(true);
    };
    const over = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    };
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const drop = (e: DragEvent) => {
      // A file field on the page (an attachment) takes its own drop.
      if (!hasFiles(e) || (e.target as Element | null)?.closest?.('input[type=file]')) {
        depth = 0;
        setDragging(false);
        return;
      }
      e.preventDefault();
      depth = 0;
      setDragging(false);
      // A dialog is open (a booking being edited): the drop is not meant for the import.
      if (document.querySelector('dialog[open]')) return;
      const files = Array.from(e.dataTransfer?.files ?? []);
      if (files.length === 0) return;
      toTransactions.current();
      void (async () => {
        for (const file of files) await addBankFile(file, { refuseAsLine: true });
      })();
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, []);

  const rawTab = params.get('tab');
  const tab: Tab = TABS.includes(rawTab as Tab) ? (rawTab as Tab) : 'overview';
  // Accounts and categories are set up once: they live in the Erweitert view, unless the user
  // already has more than the defaults (or is on that tab, e.g. from a link).
  const [advanced] = useAdvanced('finance');
  const moduleStates = useModuleStates();
  const hasMoreAccounts = (data?.accounts.length ?? 0) > 1;
  const hasOwnCategories = (data?.categories ?? []).some((c) => !DEFAULT_CATEGORY_IDS.has(c.id));
  const tabs = TABS.filter((k) =>
    k === 'accounts'
      ? advanced || hasMoreAccounts || tab === k
      : k === 'categories'
        ? advanced || hasOwnCategories || tab === k
        : true,
  );
  // Accounts in several currencies: one currency at a time, nothing is converted or mixed.
  const currencies = useMemo(() => (data ? currenciesOf(data.accounts) : [mainCurrency()]), [data]);
  const rawCur = params.get('cur');
  const currency =
    rawCur && currencies.includes(rawCur) ? rawCur : (currencies[0] ?? mainCurrency());
  // One filtered copy per data read and currency: a new object on every render made every figure below recompute.
  const view = useMemo(
    () => (data && currencies.length > 1 ? filterByCurrency(data, currency) : data),
    [data, currencies, currency],
  );
  const rawMonth = params.get('month');
  const month = rawMonth && MONTH_RE.test(rawMonth) ? rawMonth : monthOf(today());

  // The head's one figure: "Noch frei" (free.ts, main currency) with the page's one switch Heute · Woche · bis ‹horizon›,
  // the same device-local view as the card. Another currency shows its balance: free money exists in the main
  // currency only.
  const balance = totalBalance(view);
  const freeData = useFree();
  // Read on the first render, before the finance data: coming from the overview, the card's running query is taken
  // over instead of started again (shared queries linger only briefly).
  const moneyRows = useMoneyRows();
  const free = freeData && freeData.input.currency === currency ? freeData.free : undefined;
  const freeView = useFreeView();
  const hide = useValuesMasked();
  const phone = useMediaQuery(PHONE_QUERY);
  const [switchMessage, setSwitchMessage] = useState('');
  const chooseView = (next: FreeView) => {
    if (!free) return;
    void setFreeView(next);
    setSwitchMessage(
      t.finance.free.srSwitched(
        freeViewLabel(free, next),
        hide
          ? tFinance.sr.hiddenAmount
          : figureText(free, next, (m) => formatMoney(m, currency)).text,
      ),
    );
  };
  const headSwitch =
    free && free.state !== 'noAccount' && free.state !== 'waiting' ? (
      <Segmented
        label={t.finance.free.periodGroup}
        value={freeView}
        options={[
          { value: 'today' as const, label: t.finance.free.today },
          { value: 'week' as const, label: t.finance.free.week },
          { value: 'until' as const, label: t.finance.free.until(shortDate(free.horizon)) },
        ]}
        onChange={chooseView}
      />
    ) : null;
  // The block "Noch frei" finds the switch by this mark (focus after "Ist da").
  const switchBox = headSwitch ? <span data-free-switch="">{headSwitch}</span> : null;
  const accountCount = view?.accounts.length ?? 0;

  const period = params.get('period') === 'year' ? 'year' : 'month';
  const rawYear = Number(params.get('year'));
  const year = Number.isInteger(rawYear) && rawYear > 1900 ? rawYear : Number(today().slice(0, 4));

  function go(next: { tab?: Tab; month?: string; cur?: string; period?: string; year?: number }) {
    const p = new URLSearchParams(params);
    if (next.period) p.set('period', next.period);
    if (next.year) p.set('year', String(next.year));
    if (next.cur) p.set('cur', next.cur);
    if (next.tab) p.set('tab', next.tab);
    if (next.month) p.set('month', next.month);
    p.delete('new');
    // Another month or currency is another list: the panel does not keep a booking of the old one.
    if (next.month || next.cur) setPicked(null);
    setParams(p, { replace: true });
  }

  // A drop lands on "Buchungen", where its line stands.
  useEffect(() => {
    toTransactions.current = () => {
      if (tab !== 'transactions') go({ tab: 'transactions' });
    };
  });

  // Package 4b, the PWA's share target: `intake=<token>[,<token>]` – each file fetched once from the service worker –
  // or `intakeRefused=<reason>` (only the sentence). The params go at once, so a reload asks nothing again.
  const intakeTokens = params.get('intake');
  const intakeRefused = params.get('intakeRefused');
  useEffect(() => {
    if (!intakeTokens && !intakeRefused) return;
    const p = new URLSearchParams(params);
    p.delete('intake');
    p.delete('intakeRefused');
    setParams(p, { replace: true });
    void (async () => {
      if (intakeRefused) showPwaRefusal(intakeRefused);
      for (const token of (intakeTokens ?? '').split(',').slice(0, 5))
        if (token) await takePwaShare(token).catch(() => undefined);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the intake values matter; `params` changes with every navigation
  }, [intakeTokens, intakeRefused]);

  // `?new=1` (Quick-Add) opens the booking dialog; derived from the URL.
  const openTarget =
    target ??
    (params.get('new') && data && data.accounts.length > 0 ? { draft: true as const } : null);
  const closeEditor = () => {
    setTarget(null);
    if (params.get('new')) {
      const p = new URLSearchParams(params);
      p.delete('new');
      setParams(p, { replace: true });
    }
  };

  // `/finance?check=<cents>&title=<text>` (Merkliste row, palette): opens "Geht das?" prefilled, then the params go.
  // A `check` that is not a positive whole number of cents opens the empty sheet.
  const [checkFrom, setCheckFrom] = useState<{ cents?: number; title?: string } | null>(null);
  const wantsCheck = CHECK_READY && params.has('check');
  if (wantsCheck && checkFrom === null) {
    const raw = params.get('check') ?? '';
    const n = Number(raw);
    setCheckFrom({
      cents: /^\d{1,12}$/.test(raw) && n > 0 ? n : undefined,
      title: params.get('title')?.trim().slice(0, 200) || undefined,
    });
  }
  useEffect(() => {
    if (!wantsCheck) return;
    const p = new URLSearchParams(params);
    p.delete('check');
    p.delete('title');
    setParams(p, { replace: true });
  }, [wantsCheck, params, setParams]);

  const canAdd = !!data && data.accounts.length > 0;
  const addBooking = () => setTarget({ draft: true });
  /** An account, but no booking yet. */
  const firstUse = canAdd && data.txs.length === 0;
  // QA 7 E4: nothing to base the head's figure on yet: the empty state carries the page alone. "Verlauf" shows the net
  // worth, so there the balance of every account decides (a savings account is money too).
  const nothingYet = headFigureHasNoBase(firstUse, free, balance);
  const noNetWorth = headFigureHasNoBase(firstUse, undefined, balance);
  // QA 8 G1: bookings but no balance ever entered: no figure in the head ("67,20 € fehlen" only counts what went out);
  // the block "Noch frei" asks for the balance, and its "Kontostand eintragen" is the one filled step.
  const noBalance = asksForBalance(free);
  const figureLoading = data === undefined || (tab !== 'trend' && freeData === undefined);
  // "Verlauf" needs two month ends for a curve; until then its empty state holds the one filled step.
  const trendPoints = useMemo(
    () => (tab === 'trend' && view ? netWorthSeries(view.accounts, view.txs, today(), 12) : []),
    [tab, view],
  );
  const trendEmpty = tab === 'trend' && !!view && trendPoints.length < 2;

  // The panel shows the booking that was picked in the list (any row the list can show: a search hit from another
  // month, a filtered row). Nothing is picked by default: the list knows its rows, the page does not.
  const detail: Stored<Transaction> | undefined = picked
    ? view?.txs.find((x) => x.id === picked.id)
    : undefined;
  const openBooking = (tx: Stored<Transaction>) =>
    wideScreen ? setPicked({ id: tx.id }) : setTarget(tx);

  // The month's navigation: at the top of "Buchungen"; on "Monat" above the look back (OverviewTab), on the phone on top.
  const monthNav = (
    <div className={styles.filter} role="group" aria-label={tFinance.month}>
      <IconButton
        label={tFinance.prevMonth}
        onClick={() => go({ month: addMonthsToMonth(month, -1) })}
      >
        <Icon name="chevronLeft" size={20} />
      </IconButton>
      <span className={styles.monthLabel} aria-live="polite" data-testid="month-label">
        {formatMonth(month)}
      </span>
      <IconButton
        label={tFinance.nextMonth}
        onClick={() => go({ month: addMonthsToMonth(month, 1) })}
      >
        <Icon name="chevronRight" size={20} />
      </IconButton>
      {month !== monthOf(today()) ? (
        <Button variant="ghost" onClick={() => go({ month: monthOf(today()) })}>
          {tFinance.currentMonth}
        </Button>
      ) : null}
    </div>
  );

  return (
    <>
      {dragging ? (
        // A visible text while a file hovers; hidden from screen readers (the button is the accessible way, A11Y §7).
        <div className={styles.dropLayer} aria-hidden="true" data-testid="finance-drop">
          <span className={styles.dropZone}>
            <Icon name="upload" size={32} />
            {tFinance.import.drop}
          </span>
        </div>
      ) : null}
      <PageHeader
        title={tFinance.title}
        // The month switch is a short first row, and so is the context line of "Verlauf"; the other tabs start with
        // wider content.
        besideContent={tab === 'overview' || tab === 'transactions' || tab === 'trend'}
        views={
          <Tabs
            label={tFinance.tabsLabel}
            value={tab}
            options={tabs.map((k) => ({
              value: k,
              // The first tab names what it shows: "Monat", or "Jahr" while the year is open (no "Monat" above "Jahr").
              label:
                k === 'overview' && period === 'year'
                  ? tFinance.tabs.overviewYear
                  : tFinance.tabs[k],
            }))}
            onChange={(k) => go({ tab: k })}
          />
        }
      >
        {/* While nothing is booked, or "Verlauf" has no curve yet, the empty state holds the one filled step (U26). */}
        <PageAction
          short={tFinance.addTransactionShort}
          variant={
            (firstUse && (tab === 'overview' || tab === 'transactions')) ||
            trendEmpty ||
            // No account: "Konto anlegen" in the block "Noch frei" is the one filled step; no balance: its
            // "Kontostand eintragen".
            ((!canAdd || noBalance) && tab === 'overview')
              ? 'secondary'
              : 'primary'
          }
          onClick={addBooking}
          disabled={!canAdd}
        >
          <Icon name="plus" size={18} />
          {tFinance.addTransaction}
        </PageAction>
        <StartDataMenu
          moduleId="finance"
          items={
            tab === 'transactions' && canExport
              ? [
                  {
                    id: 'export-csv',
                    label: t.finance.ext.export.button,
                    onSelect: () => void exportRun.current?.(),
                  },
                  advancedItem,
                ]
              : [advancedItem]
          }
        />
      </PageHeader>

      {figureLoading ? (
        // The page's own figure is still being read: its place is held (same shape, hidden), so the frame's default
        // figure ("Kontostand", `contributions.headline`) never paints for a moment. A tap on that one revealed the
        // amounts, and the reveal was gone once "Noch frei" took its place.
        <HeroSlot area="figure">
          <div className={styles.figurePending} aria-hidden="true" data-testid="hero-pending">
            <HeroFigure value={' '} detail={' '} />
          </div>
        </HeroSlot>
      ) : (tab === 'trend' ? noNetWorth : nothingYet) ? null : tab !== 'trend' && noBalance ? (
        // Claimed and left empty: the frame's default figure ("Kontostand −67,20 €") never stands in its place.
        <HeroSlot area="figure">{null}</HeroSlot>
      ) : tab === 'trend' ? (
        // "Verlauf" shows what the accounts hold (net worth): the head's one figure here, named in its context line.
        // No red below zero: a minus sign says it, and there is no notion of debt in the data.
        balance !== undefined && accountCount > 0 ? (
          <HeroSlot area="figure">
            <HeroFigure
              value={formatMoney(balance, currency)}
              detail={tFinance.netWorth.named(accountCount)}
              sensitive
              testId="hero"
            />
          </HeroSlot>
        ) : null
      ) : free && free.state !== 'noAccount' ? (
        <>
          <HeroSlot area="figure">
            {/* QA 7 K3: no control in the figure – the switch Heute/Woche/bis … stands in the block "Noch frei" under
                the head (desktop and phone); the context line names the view it shows. Never red: a minus is not a
                judgement (CONCEPT §1.3); past 0 it says "… fehlen" (QA 7 G2, QA 8 G1). */}
            <HeroFigure
              value={figureText(free, freeView, (m) => formatMoney(m, currency)).text}
              detail={
                free.state === 'waiting'
                  ? t.finance.free.waitingLabel
                  : `${t.finance.free.label} · ${freeViewLabel(free, freeView)}`
              }
              sensitive
              testId="hero"
            />
          </HeroSlot>
        </>
      ) : balance !== undefined && accountCount > 0 && freeData ? (
        <HeroSlot area="figure">
          <HeroFigure
            value={formatMoney(balance, currency)}
            detail={tFinance.headline.named(false, accountCount)}
            sensitive
            testId="hero"
          />
        </HeroSlot>
      ) : null}

      <p className="sr-only" aria-live="polite" data-testid="head-region">
        {switchMessage}
      </p>
      <NowStrip modules={['finance', 'invoices', 'budgets']} />
      {currencies.length > 1 &&
      (tab === 'overview' || tab === 'transactions' || tab === 'trend') ? (
        <div className={styles.tabs}>
          <Segmented
            label={t.money.currency}
            value={currency}
            options={currencies.map((c) => ({ value: c, label: c }))}
            onChange={(c) => go({ cur: c })}
          />
        </div>
      ) : null}

      {/* The year view is a power view: the switch shows in Erweitert (or while the year is open, e.g. from a link). */}
      {tab === 'overview' && (advanced || period === 'year') ? (
        <div className={styles.tabs}>
          <Segmented
            label={t.finance.ext.period.label}
            value={period}
            options={[
              { value: 'month' as const, label: t.finance.ext.period.month },
              { value: 'year' as const, label: t.finance.ext.period.year },
            ]}
            onChange={(v) => go({ period: v })}
          />
        </div>
      ) : null}

      {tab === 'overview' && period === 'year' ? (
        <div className={styles.filter} role="group" aria-label={t.finance.ext.period.year}>
          <IconButton label={t.finance.ext.period.prevYear} onClick={() => go({ year: year - 1 })}>
            <Icon name="chevronLeft" size={20} />
          </IconButton>
          <span className={styles.monthLabel} aria-live="polite" data-testid="year-label">
            {year}
          </span>
          <IconButton label={t.finance.ext.period.nextYear} onClick={() => go({ year: year + 1 })}>
            <Icon name="chevronRight" size={20} />
          </IconButton>
        </div>
      ) : null}

      {/* On the desktop "Monat" shows the month switch above the look back (OverviewTab); on the phone it stays the
          first row, which also carries the head's "⋯" (besideContent) and keeps the page's start at y ≤ 220. */}
      {!firstUse && (tab === 'transactions' || (tab === 'overview' && period === 'month' && phone))
        ? monthNav
        : null}

      {data && view ? (
        <CurrencyContext.Provider value={currency}>
          {/* Wide pages. Overview: the month's bookings sit next to it instead of a tab away. Buchungen: the list at
              the page width, the picked booking in the panel (master–detail). */}
          <div className={styles.monthSplit} data-tab={tab}>
            <SplitView
              enabled={
                wideScreen &&
                ((tab === 'overview' && period === 'month' && !firstUse) ||
                  (tab === 'transactions' && detail !== undefined))
              }
              asideLabel={
                tab === 'transactions' ? t.finance.ext.detail.label : tFinance.tabs.transactions
              }
              // Beside "Monat" the month's bookings scroll with the page; the last one is never cut (ANALYSIS §3).
              flow={tab === 'overview'}
              aside={
                tab === 'transactions' && detail ? (
                  <TransactionDetail
                    tx={detail}
                    data={view}
                    onEdit={() => setTarget(detail)}
                    onClose={() => setPicked(null)}
                  />
                ) : (
                  <section aria-label={tFinance.tabs.transactions}>
                    <SectionTitle className={styles.asideTitle}>
                      {tFinance.tabs.transactions}
                    </SectionTitle>
                    <TransactionsTab data={view} month={month} onOpen={setTarget} />
                  </section>
                )
              }
            >
              {tab === 'overview' && period === 'month' ? (
                firstUse ? (
                  // B6: nothing booked yet: no row of zeros and no flat curve, one sentence and one verb.
                  <TransactionsTab
                    data={view}
                    month={month}
                    onOpen={setTarget}
                    onAdd={addBooking}
                    firstSentence={nothingYet}
                  />
                ) : (
                  <OverviewTab
                    data={view}
                    month={month}
                    narrow={wideScreen}
                    free={freeData}
                    rows={moneyRows}
                    // Phone: the switch stands in the block, so the page starts right under the head (y ≤ 220).
                    viewSwitch={switchBox}
                    monthNav={phone ? undefined : monthNav}
                  />
                )
              ) : null}
              {tab === 'overview' &&
              period === 'month' &&
              !firstUse &&
              // Only once the overview above has its reads (it paints nothing before): alone on top, the link
              // was pushed below the fold when they came (layout shift on a fresh load, e2e finance-cls).
              view &&
              freeData &&
              moneyRows &&
              moduleStates?.subscriptions ? (
                <Link
                  to="/subscriptions"
                  className={styles.moduleLink}
                  data-testid="finance-to-subscriptions"
                >
                  <Icon name="repeat" size={18} />
                  <span>
                    <strong>{tFinance.toSubscriptions}</strong>
                    <small>{tFinance.toSubscriptionsHint}</small>
                  </span>
                  <Icon name="chevronRight" size={16} />
                </Link>
              ) : null}
              {/* The year view keeps "Noch frei" on top: it is about now, not about the year. */}
              {tab === 'overview' && period === 'year' && freeData && free ? (
                <div className={blocks.ahead}>
                  <FreeBlock res={freeData} data={view} viewSwitch={switchBox} />
                </div>
              ) : null}
              {tab === 'overview' && period === 'year' && freeData ? (
                // After the free figure is read: the block on top never pushes the year down.
                <YearView data={view} year={year} />
              ) : null}
              {/* Mounted once above the list: the list's empty and full states never remount the lines. */}
              {/* Package 5: payment suggestions on top, above the import lines (Android APK only fills it). */}
              {tab === 'transactions' ? <SuggestionGroup data={view} /> : null}
              {tab === 'transactions' ? <ImportLines /> : null}
              {tab === 'transactions' ? (
                <h2 className="sr-only">{tFinance.tabs.transactions}</h2>
              ) : null}
              {tab === 'transactions' ? (
                <TransactionsTab
                  data={view}
                  month={month}
                  onOpen={openBooking}
                  onEdit={wideScreen ? setTarget : undefined}
                  onAdd={canAdd ? addBooking : undefined}
                  firstSentence={nothingYet}
                  selectedId={wideScreen ? detail?.id : undefined}
                  onExport={takeExport}
                  intake
                />
              ) : null}
              {/* Tabs with an amount column keep a reading measure: the amount stays near its name (G-b). */}
              {tab === 'trend' ? (
                <div className={styles.measure}>
                  <NetWorthTab data={view} all={data} points={trendPoints} />
                </div>
              ) : null}
              {tab === 'accounts' ? (
                <div className={styles.measure}>
                  <AccountsTab data={data} />
                </div>
              ) : null}
              {tab === 'categories' ? <CategoriesTab data={data} /> : null}
            </SplitView>
          </div>

          <TransactionEditor
            target={openTarget}
            data={data}
            onClose={closeEditor}
            onDuplicated={setTarget}
          />
        </CurrencyContext.Provider>
      ) : null}
      <CheckSheet
        // Only once the params are gone: the dialog's own history entry (Back closes it) must not lead back to them.
        open={checkFrom !== null && !wantsCheck}
        onClose={() => setCheckFrom(null)}
        initialCents={checkFrom?.cents}
        initialTitle={checkFrom?.title}
        confirmIn="toast"
      />
    </>
  );
}
