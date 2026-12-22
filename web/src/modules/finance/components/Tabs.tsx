import { PickBankFile } from '../intake/ImportLine';
import { accountCounts } from '../free';
import blocks from './pageBlocks.module.css';
import { compareText } from '@/core/i18n/format';
import { memo, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { currencyOf, formatMoney, parseMoney } from '@/core/money';
import { getPlatform } from '@/core/platform';
import { useUiStore } from '@/stores/ui';
import { useAdvanced } from '@/core/settings/comfort';
import { useCurrency } from '../currency';
import { formatDay, today } from '@/core/time/dates';
import { t } from '@/strings';
import { changeWithUndo, deleteWithUndo } from '@/core/undo/withToast';
import {
  Amount,
  Button,
  EmptyState,
  Icon,
  ItemList,
  ItemRow,
  patternStyles,
  Segmented,
  SelectField,
  Switch,
  TextField,
  SectionTitle,
} from '@/ui';
import { transactionRepo } from '../repo';
import { AccountEditor, CategoryEditor, type AccountTarget, type CategoryTarget } from './Editors';
import { RulesList } from './RulesList';
import { balances, filterTransactions, isTransfer, signed, type TxFilter } from '../logic';
import { applyBookingFilter, type BookingFilter } from '../analysis';
import { bookingsCsv } from '../export';
import { decimalSeparator } from '@/core/i18n/format';
import { TransferEditor, transferPair, type TransferTarget } from './TransferEditor';
import type { FinanceData } from '../types';
import type { Stored } from '@/core/db/types';
import type { Account, Transaction } from '../schema';
import { categoryIcon } from '../categoryIcon';
import styles from '../routes/finance.module.css';
import { SignatureMark } from '@/ui/identity';
import { Spark } from '@/ui/charts';
import { netWorthSeries } from '../netWorth';
import { tFinance } from '@/strings.finance';

export function TransactionsTab({
  data,
  month,
  onOpen,
  onEdit,
  onAdd,
  firstSentence,
  selectedId,
  onExport,
  intake,
}: {
  data: FinanceData;
  month: string;
  onOpen: (tx: Stored<Transaction>) => void;
  /** Master–detail: `onOpen` only picks the row then; "Bearbeiten" in the row's menu opens the dialog at once. */
  onEdit?: (tx: Stored<Transaction>) => void;
  /** Opens a new booking: the one verb of the empty list (B6). */
  onAdd?: () => void;
  /** Nothing booked and nothing under the head's figure (E4): the empty sentence says what the first booking gives. */
  firstSentence?: boolean;
  /** The booking shown in the detail panel of a wide page: its row is marked. */
  selectedId?: string;
  /**
   * The page's "⋯" menu exports what this list shows (G7): the list keeps the filter state, so it hands the page
   * the export of its current rows, or `null` while there is nothing to export.
   */
  onExport?: (run: (() => Promise<void>) | null) => void;
  /** The Buchungen tab itself: the import lines on top and "Datei einlesen" beside the search (package 4a). */
  intake?: boolean;
}) {
  const [params] = useSearchParams();
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<TxFilter['kind']>('all');
  // `?category=<id>` (the budget history link) starts the list filtered by that category.
  const urlCategory = params.get('category');
  const fromUrl =
    urlCategory && data.categories.some((c) => c.id === urlCategory) ? urlCategory : '';
  const [more, setMore] = useState(fromUrl !== '');
  const [advanced] = useAdvanced('finance');
  const [extra, setExtra] = useState<{
    accountId: string;
    categoryId: string;
    min: string;
    max: string;
    withTransfers: boolean;
  }>({ accountId: '', categoryId: fromUrl, min: '', max: '', withTransfers: true });
  const [transfer, setTransfer] = useState<TransferTarget>(null);
  const category = useMemo(
    () => new Map(data.categories.map((c) => [c.id, c.name])),
    [data.categories],
  );
  const account = useMemo(() => new Map(data.accounts.map((a) => [a.id, a.name])), [data.accounts]);
  // The field answers at once; the list (filter and rows) follows one beat later (QA 8, Z11).
  const deferredQuery = useDeferredValue(query);
  // A text search looks through all months ("where was that booking"); the kind chips stay in the month.
  const searching = deferredQuery.trim() !== '';
  const extraAccount = extra.accountId;
  const extraCategory = extra.categoryId;
  const narrowed =
    extra.accountId !== '' ||
    extra.categoryId !== '' ||
    extra.min !== '' ||
    extra.max !== '' ||
    !extra.withTransfers;
  const inMonth = useMemo(() => {
    const advancedFilter: BookingFilter = {
      accountId: extraAccount || undefined,
      categoryId: extraCategory || undefined,
      minMinor: parseMoney(extra.min) ?? undefined,
      maxMinor: parseMoney(extra.max) ?? undefined,
      withTransfers: extra.withTransfers,
    };
    return filterTransactions(
      applyBookingFilter(
        searching ? data.txs : data.txs.filter((x) => x.date.slice(0, 7) === month),
        advancedFilter,
        data.categories,
      ),
      { query: deferredQuery, kind },
      (id) => (id ? category.get(id) : undefined),
    ).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  }, [
    data.txs,
    data.categories,
    month,
    searching,
    deferredQuery,
    kind,
    extra,
    extraAccount,
    extraCategory,
    category,
  ]);
  const filtering = searching || kind !== 'all' || narrowed;
  const exportCsv = async () => {
    const e = t.finance.ext.export;
    const csv = bookingsCsv(
      inMonth,
      (id) => account.get(id) ?? '',
      (id) => (id ? (category.get(id) ?? '') : ''),
      { header: e.header, expense: e.expense, income: e.income, transfer: e.transfer },
      { decimal: decimalSeparator() === ',' ? ',' : '.', bom: true },
    );
    const name = `${e.file}-${filtering ? 'filter' : month}.csv`;
    if ((await getPlatform().saveFile({ fileName: name, data: csv, mime: 'text/csv' })) === 'saved')
      useUiStore.getState().toast(e.done);
  };
  // The export always takes the rows of this moment (search, kind, month, the filters of "Mehr").
  useEffect(() => {
    onExport?.(inMonth.length > 0 ? exportCsv : null);
  });
  useEffect(() => () => onExport?.(null), [onExport]);
  if (data.txs.length === 0 || (inMonth.length === 0 && !filtering))
    return (
      <>
        {/* The empty list keeps "Datei einlesen": a first bank import is the likeliest start (A11Y §7). */}
        {intake ? (
          <div className={styles.toolbarRow}>
            <PickBankFile />
          </div>
        ) : null}
        {/* C23: one verb – the head's "Buchung eintragen"; import and setup sit in the page's ⋯ menu, transfers on "Konten". */}
        <EmptyState
          title={firstSentence ? tFinance.emptyFirst : tFinance.noTransactions}
          testId="finance-empty"
          motif={<SignatureMark id="bankCard" size={64} />}
        >
          {/* B6: one sentence and one verb, while nothing was ever booked. In an empty month the head's action
              (the phone's plus) is right there and stays the one entry. */}
          {onAdd && data.txs.length === 0 ? (
            <Button variant="primary" onClick={onAdd}>
              {tFinance.emptyAction}
            </Button>
          ) : null}
        </EmptyState>
        <TransferEditor target={transfer} data={data} onClose={() => setTransfer(null)} />
      </>
    );

  const days = [...new Set(inMonth.map((x) => x.date))];
  const dayFormat = searching ? 'EEEE, d. MMMM yyyy' : 'EEEE, d. MMMM';
  return (
    <div>
      <div className={intake ? styles.searchRow : styles.searchBox}>
        <TextField
          label={tFinance.searchBookings}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {intake ? <PickBankFile /> : null}
      </div>
      {/* The filters stay in the "Erweitert" layer; the export of what the list shows is in the page's "⋯" menu (G7). */}
      {advanced || narrowed || more ? (
        <div className={styles.toolbarRow}>
          <Button variant="ghost" aria-expanded={more} onClick={() => setMore(!more)}>
            {t.finance.ext.filter.more}
            {narrowed ? ' •' : ''}
          </Button>
        </div>
      ) : null}
      {more ? (
        <div className={styles.filterBox}>
          <div className={styles.toolbarRow}>
            <Button
              variant="ghost"
              onClick={() => setTransfer({ draft: true })}
              disabled={data.accounts.length < 2}
            >
              <Icon name="repeat" size={18} />
              {t.finance.ext.transfer.button}
            </Button>
          </div>
          <div className={styles.split}>
            <SelectField
              label={t.finance.ext.filter.account}
              value={extra.accountId}
              onChange={(e) => setExtra({ ...extra, accountId: e.target.value })}
            >
              <option value="">{t.finance.ext.filter.allAccounts}</option>
              {data.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </SelectField>
            <SelectField
              label={t.finance.ext.filter.category}
              value={extra.categoryId}
              onChange={(e) => setExtra({ ...extra, categoryId: e.target.value })}
            >
              <option value="">{t.finance.ext.filter.allCategories}</option>
              {data.categories
                .filter((c) => !c.parentId || c.id === extra.categoryId)
                .sort((a, b) => compareText(a.name, b.name))
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </SelectField>
          </div>
          <div className={styles.split}>
            <TextField
              label={t.finance.ext.filter.minAmount}
              inputMode="decimal"
              value={extra.min}
              onChange={(e) => setExtra({ ...extra, min: e.target.value })}
            />
            <TextField
              label={t.finance.ext.filter.maxAmount}
              inputMode="decimal"
              value={extra.max}
              onChange={(e) => setExtra({ ...extra, max: e.target.value })}
            />
          </div>
          <Switch
            label={t.finance.ext.filter.withTransfers}
            checked={extra.withTransfers}
            onChange={(v) => setExtra({ ...extra, withTransfers: v })}
          />
          {narrowed ? (
            <Button
              variant="ghost"
              onClick={() =>
                setExtra({ accountId: '', categoryId: '', min: '', max: '', withTransfers: true })
              }
            >
              {t.finance.ext.filter.reset}
            </Button>
          ) : null}
        </div>
      ) : null}
      <TransferEditor target={transfer} data={data} onClose={() => setTransfer(null)} />
      <Segmented
        label={tFinance.filterKind}
        value={kind}
        options={[
          { value: 'all' as const, label: tFinance.filterAll },
          { value: 'expense' as const, label: tFinance.expenseOne },
          { value: 'income' as const, label: tFinance.incomeOne },
        ]}
        onChange={setKind}
      />
      {searching ? (
        <p className={styles.muted}>{tFinance.searchAllMonths(inMonth.length)}</p>
      ) : null}
      {filtering && inMonth.length === 0 ? <p>{tFinance.noMatches}</p> : null}
      <BookingDays
        rows={inMonth}
        days={days}
        dayFormat={dayFormat}
        data={data}
        category={category}
        account={account}
        selectedId={selectedId}
        onOpen={onOpen}
        onEdit={onEdit}
        onTransfer={setTransfer}
      />
    </div>
  );
}

/**
 * The day groups of the Buchungen list. Memoised: while the search box is typed into, the rows only
 * follow the deferred query, so a keystroke re-renders the field and not every row (QA 8, Z11).
 */
const BookingDays = memo(function BookingDays({
  rows: inMonth,
  days,
  dayFormat,
  data,
  category,
  account,
  selectedId,
  onOpen,
  onEdit,
  onTransfer: setTransfer,
}: {
  rows: Stored<Transaction>[];
  days: string[];
  dayFormat: string;
  data: FinanceData;
  category: Map<string, string>;
  account: Map<string, string>;
  selectedId?: string;
  onOpen: (tx: Stored<Transaction>) => void;
  onEdit?: (tx: Stored<Transaction>) => void;
  onTransfer: (target: TransferTarget) => void;
}) {
  const currency = useCurrency();
  return (
    <>
      {days.map((d) => (
        <section key={d} aria-label={formatDay(d, dayFormat)}>
          <h3 className={styles.dayHead}>{formatDay(d, dayFormat)}</h3>
          <ItemList label={formatDay(d, dayFormat)}>
            {inMonth
              .filter((x) => x.date === d)
              .map((x) => {
                const isTr = isTransfer(x);
                const pair = isTr ? transferPair(data, x) : undefined;
                const title = isTr
                  ? t.finance.ext.transfer.label
                  : x.payee || x.note || (x.categoryId && category.get(x.categoryId)) || '–';
                const metaCategory = isTr
                  ? pair
                    ? t.finance.ext.transfer.meta(
                        account.get(pair.out.accountId) ?? '–',
                        account.get(pair.in.accountId) ?? '–',
                      )
                    : (account.get(x.accountId) ?? '–')
                  : x.splits?.length
                    ? t.finance.ext.split.parts(x.splits.length)
                    : (x.categoryId && category.get(x.categoryId)) || tFinance.noCategory;
                const remove = () =>
                  void deleteWithUndo(() =>
                    pair
                      ? transactionRepo.removeMany([pair.out.id, pair.in.id])
                      : transactionRepo.remove(x.id),
                  );
                return (
                  <ItemRow
                    key={x.id}
                    className={styles.bookingRow}
                    current={x.id === selectedId}
                    lead={
                      <span className={styles.catIcon} aria-hidden="true">
                        <Icon
                          name={categoryIcon(data.categories.find((c) => c.id === x.categoryId))}
                          size={16}
                        />
                      </span>
                    }
                    title={title}
                    meta={`${metaCategory}${isTr ? '' : ` · ${account.get(x.accountId) ?? '–'}`}${x.repeat ? ` · ${tFinance.repeatMeta(tFinance.repeatOptions[x.repeat])}` : ''}`}
                    onOpen={() => (pair ? setTransfer(pair) : onOpen(x))}
                    // The payee in the row (F2 / double click); a transfer keeps its own editor.
                    onRename={
                      pair || isTr
                        ? undefined
                        : (payee) =>
                            void changeWithUndo(() => transactionRepo.update(x.id, { payee }))
                    }
                    renameValue={pair || isTr ? undefined : (x.payee ?? '')}
                    renameLabel={tFinance.renamePayee}
                    onSwipeLeft={remove}
                    swipeLeftLabel={t.actions.delete}
                    menu={[
                      ...(onEdit && !pair
                        ? [{ id: 'edit', label: t.actions.edit, onSelect: () => onEdit(x) }]
                        : []),
                      ...(isTr ? [] : data.categories)
                        .filter((c) => c.kind === x.kind && c.id !== x.categoryId)
                        .sort((a, b) => compareText(a.name, b.name))
                        .map((c) => ({
                          id: `cat-${c.id}`,
                          group: tFinance.changeCategory,
                          label: c.name,
                          onSelect: () =>
                            void changeWithUndo(() =>
                              transactionRepo.update(x.id, { categoryId: c.id }),
                            ),
                        })),
                      { id: 'delete', label: t.actions.delete, danger: true, onSelect: remove },
                    ]}
                    endAtEdge
                    end={
                      <span
                        className={`${styles.amount} ${x.kind === 'income' && !isTr ? styles.income : ''}`}
                      >
                        <Amount>
                          {x.kind === 'income' ? '+' : '−'}
                          {formatMoney(Math.abs(signed(x)), currency)}
                        </Amount>
                      </span>
                    }
                  />
                );
              })}
          </ItemList>
        </section>
      ))}
    </>
  );
});

/** The kind as the row's meta, left out when the name already starts with it ("Girokonto / Girokonto", "Savings account / Savings"). */
export function kindMeta(a: Pick<Account, 'name' | 'kind'>): string | undefined {
  if (!a.kind) return undefined;
  const label = t.finance.ext.accountKind[a.kind];
  return a.name.trim().toLocaleLowerCase().startsWith(label.toLocaleLowerCase())
    ? undefined
    : label;
}

export function AccountsTab({ data }: { data: FinanceData }) {
  const [target, setTarget] = useState<AccountTarget>(null);
  const [transfer, setTransfer] = useState<TransferTarget>(null);
  const day = today();
  // The shape of each balance over the last six month ends (from the account's start; the newest point is today).
  // One pass over the bookings per account: once per data read, not on every dialog toggle.
  const shapes = useMemo(
    () =>
      new Map(
        data.accounts.map((a) => [
          a.id,
          netWorthSeries([a], data.txs, day, 6).map((p) => p.valueMinor),
        ]),
      ),
    [data, day],
  );
  const map = balances(data.accounts, data.txs, day);

  return (
    <>
      <div className={patternStyles.gapBottom + ' ' + patternStyles.hstack}>
        {/* Secondary: the page's primary is "Buchung eintragen" in the head (one primary per view). */}
        <Button onClick={() => setTarget({ draft: true, order: data.accounts.length })}>
          <Icon name="plus" size={18} />
          {tFinance.addAccount}
        </Button>
        {data.accounts.length > 1 ? (
          <Button variant="ghost" onClick={() => setTransfer({ draft: true })}>
            <Icon name="repeat" size={18} />
            {t.finance.ext.transfer.button}
          </Button>
        ) : null}
      </div>
      {data.accounts.length === 0 ? (
        <EmptyState title={tFinance.noAccounts} motif={<SignatureMark id="bankCard" size={64} />} />
      ) : null}
      <ItemList label={tFinance.tabs.accounts}>
        {data.accounts.map((a) => (
          <ItemRow
            key={a.id}
            title={a.name}
            meta={
              accountCounts(a) ? (
                kindMeta(a)
              ) : (
                // The quiet mark of an account outside "Noch frei" (COPY §9): text, no colour of its own.
                <>
                  {kindMeta(a)}
                  <span className={blocks.notCounted} data-testid={`not-counted-${a.name}`}>
                    {tFinance.page.notCounted}
                  </span>
                </>
              )
            }
            onOpen={() => setTarget(a)}
            below={
              (shapes.get(a.id)?.length ?? 0) > 1 ? (
                <span className={styles.accountShape} data-testid={`shape-${a.name}`}>
                  <Spark values={shapes.get(a.id)!} label={t.widgets.kpiSeries} />
                </span>
              ) : undefined
            }
            end={
              <span className={styles.amount} data-testid={`balance-${a.name}`}>
                <Amount>{formatMoney(map.get(a.id) ?? 0, currencyOf(a))}</Amount>
              </span>
            }
          />
        ))}
      </ItemList>
      <AccountEditor target={target} onClose={() => setTarget(null)} />
      <TransferEditor target={transfer} data={data} onClose={() => setTransfer(null)} />
    </>
  );
}

export function CategoriesTab({ data }: { data: FinanceData }) {
  const [target, setTarget] = useState<CategoryTarget>(null);
  const groups = [
    { kind: 'expense' as const, title: tFinance.expenseCategories },
    { kind: 'income' as const, title: tFinance.incomeCategories },
  ];
  const byName = (a: { name: string }, b: { name: string }) => compareText(a.name, b.name);
  const row = (c: FinanceData['categories'][number], child: boolean) => (
    <ItemRow
      key={c.id}
      className={child ? styles.childRow : undefined}
      title={c.name}
      onOpen={() => setTarget(c)}
      lead={
        <span className={styles.catIcon} aria-hidden="true">
          <Icon name={categoryIcon(c)} size={16} />
        </span>
      }
    />
  );
  return (
    <>
      {groups.map((g) => {
        const all = data.categories.filter((c) => c.kind === g.kind);
        const ids = new Set(all.map((c) => c.id));
        // A child whose parent is gone is shown as a top-level one.
        const tops = all.filter((c) => !c.parentId || !ids.has(c.parentId)).sort(byName);
        return (
          <section key={g.kind} aria-label={g.title}>
            <SectionTitle className={styles.sectionTitle}>{g.title}</SectionTitle>
            <ItemList label={g.title}>
              {tops.flatMap((c) => [
                row(c, false),
                ...all
                  .filter((k) => k.parentId === c.id)
                  .sort(byName)
                  .map((k) => row(k, true)),
              ])}
            </ItemList>
            <div className={`${patternStyles.hstack} ${styles.groupFoot}`}>
              <Button onClick={() => setTarget({ draft: true, kind: g.kind })}>
                <Icon name="plus" size={18} />
                {tFinance.addCategory}
              </Button>
            </div>
          </section>
        );
      })}
      <RulesList categories={data.categories} />
      <CategoryEditor
        target={target}
        categories={data.categories}
        onClose={() => setTarget(null)}
      />
    </>
  );
}
