import { createElement } from 'react';
import { bankDedupeKey, type BankParseResult, type BankTransaction } from '@/core/io/bank';
import { getMeta } from '@/core/db/metaKv';
import type { Stored } from '@/core/db/types';
import { addDaysStr } from '@/core/time/dates';
import { today as todayStr } from '@/core/time/now';
import { listOpenInvoices } from '@/modules/invoices/public';
import { currencyOf, formatMoney, parseMoney, formatMoneyInput } from '@/core/money';
import type {
  ImportCandidate,
  ImportInput,
  ImporterRuntime,
  ImportParseResult,
  PreviewRow,
} from '@/core/importer/types';
import { t } from '@/strings';
import { tOnboarding } from '@/strings.onboarding';
import { formatDay } from '@/core/time/dates';
import { listSubscriptionCharges, listSubscriptionNames } from '@/modules/subscriptions/public';
import { accountRepo, categoryRepo, ensureDefaults, transactionRepo } from './repo';
import { keywordCategory, suggestCategories } from './categoryHints';
import { MAPPING_EXTRA, readBank, type BankRead } from './bankRead';
import { mainIncomeOf } from './free';
import { currenciesOf, occurrenceDue } from './logic';
import { incomeCategoryName, incomeName } from './incomeName';
import { occurrenceId } from './income';
import type { Transaction } from './schema';
import { occurrenceKeys, refOf } from './intake/bankRef';
import { checkBankRows } from './intake/checkFile';
import { matchRows, type MatchResult } from './intake/match';
import { isPaypalRow, loadPaypalAccount, paypalAccountOf, paypalTransferId } from './intake/paypal';
import {
  afterBankCommit,
  afterBankUndo,
  LAST_UNDO_KEY,
  SETTLE_REF,
  type LastImportUndo,
} from './intake/effects';
import { ColumnMapping } from './components/ColumnMapping';
import { RuleSuggestions } from './components/RuleSuggestions';
import {
  findRule,
  proposeRules,
  SUBSCRIPTION_REF_PREFIX,
  type BankRule,
  type RuleProposal,
} from './rules';
import { addRules, loadRules } from './rulesStore';
import { tFinance } from '@/strings.finance';

const nameKey = (name: string) => name.trim().toLowerCase();

const FORMAT_NAMES = { csv: 'CSV', camt: 'CAMT', ofx: 'OFX', qif: 'QIF' } as const;

/** "2 Zeilen wurden übersprungen – Zeile 7 (Tankstelle Süd): Datum „31.02.26“ nicht lesbar …" (B10). */
export function skippedNote(parsed: Pick<BankParseResult, 'skipped' | 'skippedRows'>): string {
  const s = t.onboarding.finance;
  const rows = parsed.skippedRows ?? [];
  if (rows.length === 0) return s.bankSkipped(parsed.skipped);
  const named = rows.map((r) => {
    const why = s.bankSkipWhy[r.reason];
    return s.bankSkippedRow(r.line, r.label, typeof why === 'string' ? why : why(r.value));
  });
  return s.bankSkippedNamed(parsed.skipped, named.join('; '), parsed.skipped - rows.length);
}

async function parseBank(
  input: ImportInput,
  accountId: string,
  currency: string,
): Promise<ImportParseResult> {
  const s = t.onboarding.finance;
  if (input.kind !== 'file') return { candidates: [], notes: [] };
  if (!accountId) return { candidates: [], notes: [s.noAccounts] };
  const read = await readBank(input.text, input.extras);
  if (read.kind === 'unknown-format') return { candidates: [], notes: [s.bankFormat] };
  if (read.kind === 'needs-mapping')
    return { candidates: [], notes: [s.bankNeedsMapping], slot: mappingSlot(read) };
  // More rows than the limit: refused with its own sentence, never truncated (CONCEPT-INTAKE §1).
  if (checkBankRows(bankRowCount(read)) === 'tooMany')
    return { candidates: [], notes: [tFinance.import.tooManyRows] };
  return (await planBank(read, accountId, currency)).result;
}

/** The column dialog of a layout nobody knows; its answer re-reads the same file. */
export function mappingSlot(
  read: Extract<BankRead, { kind: 'needs-mapping' }>,
): NonNullable<ImportParseResult['slot']> {
  const { inspection } = read;
  return {
    placement: 'resolve',
    Panel: ({ busy, submit }) =>
      createElement(ColumnMapping, {
        inspection,
        busy,
        onSubmit: (mapping) => submit({ [MAPPING_EXTRA]: JSON.stringify(mapping) }),
      }),
  };
}

/** Rows of a read file, the unreadable ones included (the 2 000-row limit counts what the file holds). */
export const bankRowCount = (read: Extract<BankRead, { kind: 'read' }>): number =>
  read.parsed.transactions.length + read.parsed.skipped;

/** The import line's counts (COPY §7), from the matching. */
export interface BankCounts {
  /** New bookings (cases 3, 6, 7, 8 – restores included). */
  fresh: number;
  /** Known by reference or key (cases 1 and 2). */
  known: number;
  /** Joined with own or planned entries (cases 4 and 5). */
  joined: number;
  /** Deleted before (case 1), listed unticked. */
  deleted: number;
  /** Rows in another currency, skipped. */
  foreign: number;
}

export interface BankPlan {
  result: ImportParseResult;
  matches: MatchResult[];
  counts: BankCounts;
  /** Bank name of a preset, else undefined (generic title). */
  bank?: string;
}

/**
 * Reads, matches (CONCEPT-INTAKE §2) and turns a bank file into preview rows for one account. Every new or joined
 * row carries `bankRef`; joins are updates of the stored booking; nothing is written here.
 */
export async function planBank(
  read: Extract<BankRead, { kind: 'read' }>,
  accountId: string,
  currency: string,
  day: string = todayStr(),
): Promise<BankPlan> {
  const s = t.onboarding.finance;
  const { parsed } = read;
  const notes: string[] = [
    'preset' in read.source
      ? s.bankDetected(read.source.preset)
      : 'remembered' in read.source
        ? s.bankRemembered
        : s.bankDetected(FORMAT_NAMES[read.source.format]),
  ];
  if (parsed.skipped > 0) notes.push(skippedNote(parsed));
  // A file in another currency is never booked to this account (no conversion): said once, calmly.
  const foreign = parsed.transactions.filter((tx) => tx.currency && tx.currency !== currency);
  const rows = parsed.transactions.filter((tx) => !tx.currency || tx.currency === currency);
  if (foreign.length > 0)
    notes.push(s.bankCurrencySkipped(foreign.length, foreign[0]!.currency, currency));
  // The same booking may legitimately occur twice on a day (two coffees): number the repeats so
  // that only a second import of the same file, not the repeat itself, counts as a duplicate.
  const keys = occurrenceKeys(rows);
  const refs = await Promise.all(rows.map((tx, i) => refOf(tx, keys[i]!.n)));
  // Earlier bookings of the same payee suggest the category (shown in the row, changeable later).
  const kindOf = (tx: BankTransaction) => (tx.amountMinor < 0 ? 'expense' : 'income');
  const dates = rows.map((tx) => tx.date).sort();
  const [all, accounts, categories, rules, subscriptions, invoices, lastUndone, paypalId] =
    await Promise.all([
      transactionRepo.table.toArray(),
      accountRepo.active().toArray(),
      categoryRepo.active().toArray(),
      loadRules(),
      listSubscriptionNames(),
      listOpenInvoices(),
      getMeta<LastImportUndo>(LAST_UNDO_KEY),
      loadPaypalAccount(),
    ]);
  // A giro row that pays PayPal is a transfer to the PayPal account once there is one (intake/paypal.ts).
  const paypal = paypalAccountOf(accounts, paypalId);
  const transferTo = paypal && paypal.id !== accountId ? paypal : undefined;
  const isTransfer = rows.map((tx) => transferTo !== undefined && isPaypalRow(tx));
  const charges =
    dates.length === 0
      ? []
      : await listSubscriptionCharges(
          addDaysStr(dates[0]!, -3),
          addDaysStr(dates[dates.length - 1]!, 3),
          currency,
        );
  const past = all.filter((x) => x.deletedAt === null);
  // A first import into an account that starts at 0: today's balance will not match the bank yet.
  const target = accounts.find((a) => a.id === accountId);
  if (target?.openingBalanceMinor === 0 && !past.some((x) => x.accountId === accountId))
    notes.push(s.bankBalanceHint);
  // Then, for payees the app has never seen, a default category from well-known names.
  const hints = suggestCategories(
    past,
    rows.map((tx) => ({ payee: tx.payee, kind: kindOf(tx) })),
  ).map(
    (hint, i) =>
      hint ??
      keywordCategory({ payee: rows[i]!.payee, purpose: rows[i]!.purpose, kind: kindOf(rows[i]!) }),
  );
  const categoryName = (id: string | undefined) => categories.find((c) => c.id === id)?.name;
  const subscriptionName = (id: string | undefined) => subscriptions.find((x) => x.id === id)?.name;

  const main = mainIncomeOf(accounts, past, currenciesOf(accounts)[0], day);
  const matches = matchRows({
    rows: rows.map((tx, i) => ({ tx, ref: refs[i]!, key: accountKey(accountId, keys[i]!.key) })),
    txs: all,
    accountId,
    ...(lastUndone ? { lastUndone } : {}),
    ...(main ? { main: { root: main.root, due: main.due, head: main.head } } : {}),
    charges,
    invoices,
    liveKeys: liveKeysOf(past),
  });
  const byId = new Map(all.map((x) => [x.id, x]));
  const money = (minor: number) => formatMoney(minor, currency);
  const short = (date: string) => formatDay(date, 'd. MMM');
  /** What every new row carries besides the rule's fields: the reference, and a link the matching found. */
  const linkOf = (m: MatchResult): string | undefined =>
    m.case === 6
      ? `${SUBSCRIPTION_REF_PREFIX}${m.subscriptionId}`
      : m.case === 7
        ? `invoice:${m.invoiceId}`
        : undefined;

  // What a confirmed rule (or an earlier booking of the payee) puts on a row.
  const build = (
    tx: BankTransaction,
    i: number,
    rule: Pick<BankRule, 'categoryId' | 'subscriptionId'> | undefined,
    chip: string | undefined,
  ): ImportCandidate => {
    const ruleCategory = categoryName(rule?.categoryId) ? rule?.categoryId : undefined;
    const categoryId = ruleCategory ?? (categoryName(hints[i]) ? hints[i] : undefined);
    const subId = subscriptionName(rule?.subscriptionId) ? rule?.subscriptionId : undefined;
    const link = subId ? `${SUBSCRIPTION_REF_PREFIX}${subId}` : linkOf(matches[i]!);
    return {
      collection: 'transaction',
      data: {
        accountId,
        kind: kindOf(tx),
        amountMinor: Math.abs(tx.amountMinor),
        date: tx.date,
        ...(categoryId ? { categoryId } : {}),
        ...(tx.payee ? { payee: tx.payee } : {}),
        ...(tx.purpose ? { note: tx.purpose } : {}),
        ...(link ? { sourceRef: link } : {}),
        bankRef: refs[i]!,
      },
      label: tx.payee || tx.purpose || money(Math.abs(tx.amountMinor)),
      // Payee is the title; the purpose and a suggested category follow in the detail line.
      detail: rowDetail(tx, i, categoryId ? categoryName(categoryId) : ''),
      dedupeKey: accountKey(accountId, keys[i]!.key),
      ...(chip ? { warning: chip } : {}),
    };
  };
  const rowDetail = (tx: BankTransaction, i: number, category = '') =>
    [
      `${formatDay(tx.date, 'd. MMM yyyy')} · ${tx.amountMinor < 0 ? '−' : '+'}${money(Math.abs(tx.amountMinor))}`,
      tx.payee ? rows[i]!.purpose : '',
      category,
    ]
      .filter(Boolean)
      .join(' · ');
  const chipFor = (rule: BankRule) =>
    tFinance.rules.applied(
      subscriptionName(rule.subscriptionId) ?? categoryName(rule.categoryId) ?? '',
    );
  const plain = (tx: BankTransaction, i: number) => {
    const rule = findRule(rules, tx);
    const useful = rule && (categoryName(rule.categoryId) || subscriptionName(rule.subscriptionId));
    return build(tx, i, useful ? rule : undefined, useful ? chipFor(rule) : undefined);
  };
  const imp = tFinance.import;

  /** A join: the stored booking takes the bank's values; listed as "mit Eintrag vom … zusammengeführt". */
  const join = (
    tx: BankTransaction,
    i: number,
    stored: Stored<Transaction>,
    after: Partial<Transaction>,
  ): ImportCandidate => {
    const fields = Object.keys(after) as (keyof Transaction)[];
    const before = Object.fromEntries(fields.map((k) => [k, stored[k]]));
    const shown = (k: keyof Transaction, v: unknown) =>
      k === 'amountMinor' ? money(Number(v)) : k === 'date' ? short(String(v)) : String(v ?? '');
    return {
      collection: 'transaction',
      id: stored.id,
      data: { ...stripEnvelope(stored), ...after },
      label: imp.joinedMark(short(stored.date)),
      detail: `${tx.payee || tx.purpose} · ${rowDetail(tx, i)}`,
      dedupeKey: accountKey(accountId, keys[i]!.key),
      update: {
        before,
        after,
        lines: fields
          .filter((k) => k !== 'bankRef' && before[k] !== after[k])
          .map((k) => ({ field: fieldName(k), from: shown(k, before[k]), to: shown(k, after[k]) })),
      },
    };
  };

  /** A new giro row that pays PayPal: one half of a transfer (no category, no payee); the other half follows on
   * "Übernehmen" (`afterBankCommit`). */
  const transferRow = (tx: BankTransaction, i: number): ImportCandidate => {
    const name = transferTo!.name;
    return {
      collection: 'transaction',
      data: {
        accountId,
        kind: kindOf(tx),
        amountMinor: Math.abs(tx.amountMinor),
        date: tx.date,
        ...(tx.purpose || tx.payee ? { note: tx.purpose || tx.payee } : {}),
        transferId: paypalTransferId(refs[i]!),
        bankRef: refs[i]!,
      },
      label: tx.amountMinor < 0 ? imp.paypalTransferOut(name) : imp.paypalTransferIn(name),
      detail: `${tx.payee || tx.purpose} · ${rowDetail(tx, i)}`,
      dedupeKey: accountKey(accountId, keys[i]!.key),
    };
  };

  const candidates = rows.map((tx, i): ImportCandidate => {
    const m = matches[i]!;
    const base = plain(tx, i);
    switch (m.case) {
      case 1:
        return m.deletedId
          ? {
              ...(isTransfer[i] ? transferRow(tx, i) : base),
              id: m.deletedId,
              restore: true,
              preselected: false,
              warning: imp.deletedMark,
            }
          : { ...(isTransfer[i] ? transferRow(tx, i) : base), known: true };
      case 2:
        return { ...base, known: true };
      case 3: {
        const head = main!.head;
        const settle: ImportCandidate = {
          ...base,
          id: occurrenceId(m.root, m.due),
          ref: `${SETTLE_REF}${m.root}:${m.due}`,
          deferred: true,
          data: { ...base.data, categoryId: head.categoryId },
        };
        if (!m.ask) return { ...settle, preselected: true };
        const name = incomeName(incomeCategoryName(head.categoryId, categories));
        return {
          ...settle,
          preselected: false,
          ask: {
            question: imp.isSalary(name, short(m.due)),
            yes: imp.isSalaryYes,
            no: imp.isSalaryNo,
            other: base,
          },
        };
      }
      case 4: {
        const stored = byId.get(m.joinId)!;
        const joined = join(tx, i, stored, {
          amountMinor: Math.abs(tx.amountMinor),
          date: tx.date,
          bankRef: refs[i]!,
        });
        if (!m.ask) return { ...joined, preselected: true };
        const name = stored.payee || categoryName(stored.categoryId) || '';
        return {
          ...joined,
          preselected: false,
          ask: {
            question: imp.amountDiffers(
              name,
              short(occurrenceDue(stored)),
              money(Math.abs(tx.amountMinor)),
            ),
            yes: imp.amountDiffersYes,
            no: imp.amountDiffersNo,
            other: base,
          },
        };
      }
      case 5: {
        const stored = byId.get(m.joinId)!;
        return {
          ...join(tx, i, stored, {
            date: tx.date,
            ...(tx.payee ? { payee: tx.payee } : {}),
            bankRef: refs[i]!,
          }),
          preselected: true,
        };
      }
      case 7:
        return {
          ...(m.restoreId ? { ...base, id: m.restoreId, restore: true, preselected: true } : base),
          tick: { label: imp.markPaid, on: true },
        };
      default: {
        // Case 8 only: a row the matching links to a subscription charge (case 6) keeps that reading.
        const row = m.case === 8 && isTransfer[i] ? transferRow(tx, i) : base;
        return m.restoreId ? { ...row, id: m.restoreId, restore: true, preselected: true } : row;
      }
    }
  });

  // Proposals for new payees: shown below the preview, ticked by hand, a rule only after "Importieren".
  const proposals = proposeRules({
    // A transfer row is no spending: it never proposes a rule.
    bookings: rows
      .filter((_, i) => !isTransfer[i])
      .map((tx) => ({ payee: tx.payee, kind: kindOf(tx) })),
    rules,
    subscriptions,
    providerNames: t.onboarding.subscriptions.suggestions,
    past,
    subscriptionCategoryId: categories.find((c) => c.id === 'cat-subs')?.id,
    categoryIds: new Set(categories.map((c) => c.id)),
  });
  const chosen = new Set<string>();
  const slot =
    proposals.length === 0
      ? undefined
      : ({
          placement: 'preview' as const,
          Panel: ({ rows: previewRows, onChange }) =>
            createElement(RuleSuggestions, {
              proposals: proposals.map((p) => ({
                proposal: p,
                label: proposalText(p, categoryName(p.categoryId)),
              })),
              chosen,
              // Ticking a proposal shows its effect on the rows of that payee right away.
              onToggle: (p: RuleProposal, on: boolean) =>
                onChange(
                  previewRows.map((r) => {
                    const tx = rows[r.index];
                    const m = matches[r.index];
                    // Only new rows take a rule; joins, known rows, the salary settle and an invoice's payment keep their reading.
                    if (
                      !tx ||
                      !m ||
                      ![6, 8].includes(m.case) ||
                      isTransfer[r.index] ||
                      r.candidate.ask ||
                      !findRule([ruleOf(p)], tx)
                    )
                      return r;
                    const next = build(
                      tx,
                      r.index,
                      on ? p : undefined,
                      on ? chipFor(ruleOf(p)) : undefined,
                    );
                    return {
                      ...r,
                      candidate: {
                        ...r.candidate,
                        data: next.data,
                        detail: next.detail,
                        warning: next.warning,
                      },
                    };
                  }),
                ),
            }),
          async onCommitted(_: PreviewRow[]) {
            await addRules(proposals.filter((p) => chosen.has(p.match)));
          },
        } satisfies ImportParseResult['slot']);
  const counts: BankCounts = { fresh: 0, known: 0, joined: 0, deleted: 0, foreign: foreign.length };
  for (const m of matches) {
    if (m.case === 1 && m.deletedId) counts.deleted++;
    else if (m.case === 1 || m.case === 2) counts.known++;
    else if (m.case === 4 || m.case === 5) counts.joined++;
    else counts.fresh++;
  }
  return {
    result: { candidates, notes, ...(slot ? { slot } : {}) },
    matches,
    counts,
    ...('preset' in read.source ? { bank: read.source.preset } : {}),
  };
}

/** A dedupe key belongs to one account: the same line on two accounts is two bookings. */
export const accountKey = (accountId: string, key: string): string => `${accountId}\u0000${key}`;

/**
 * Today's dedupe keys of stored bookings per account (`accountKey`), numbered like the rows of a file (two equal
 * coffees: `#1`, `#2`).
 */
export function liveKeysOf(txs: readonly Transaction[]): Set<string> {
  const counts = new Map<string, number>();
  return new Set(
    txs.map((tx) => {
      const base = bankDedupeKey({
        date: tx.date,
        amountMinor: tx.kind === 'expense' ? -tx.amountMinor : tx.amountMinor,
        currency: 'EUR',
        payee: tx.payee ?? '',
        purpose: tx.note ?? '',
      });
      const own = accountKey(tx.accountId, base);
      const n = (counts.get(own) ?? 0) + 1;
      counts.set(own, n);
      return `${own}#${n}`;
    }),
  );
}

function stripEnvelope(row: Stored<Transaction>): Transaction {
  const {
    id: _i,
    createdAt: _c,
    updatedAt: _u,
    deviceId: _d,
    deletedAt: _x,
    _f: _ff,
    ...data
  } = row;
  return data as Transaction;
}

function fieldName(k: keyof Transaction): string {
  const f = tFinance.import;
  return k === 'amountMinor'
    ? f.fieldAmount
    : k === 'date'
      ? f.fieldDate
      : k === 'payee'
        ? f.fieldPayee
        : k;
}

const ruleOf = (p: RuleProposal): BankRule => ({
  id: p.match,
  match: p.match,
  ...(p.categoryId ? { categoryId: p.categoryId } : {}),
  ...(p.subscriptionId ? { subscriptionId: p.subscriptionId } : {}),
});

function proposalText(p: RuleProposal, category: string | undefined): string {
  const r = tFinance.rules;
  const payee = p.payee.length > 40 ? `${p.payee.slice(0, 39)}…` : p.payee;
  if (p.subscriptionName && category) return r.proposalBoth(payee, p.subscriptionName, category);
  if (p.subscriptionName) return r.proposalSubscription(payee, p.subscriptionName);
  return r.proposalCategory(payee, category ?? '');
}

const runtime: ImporterRuntime = {
  async parse(id, input, ctx) {
    if (id === 'bank') {
      const accountId = ctx.options.accountId ?? '';
      const account = accountId ? await accountRepo.get(accountId) : undefined;
      return await parseBank(input, accountId, currencyOf(account));
    }
    if (input.kind !== 'form') return { candidates: [], notes: [] };
    const name = (input.values.name ?? '').trim();
    const balance = parseMoney(input.values.balance ?? '', { allowNegative: true });
    if (!name) return { candidates: [], notes: [tOnboarding.required] };
    if (balance === undefined)
      return { candidates: [], notes: [t.onboarding.finance.badBalance(formatMoneyInput(123456))] };
    const order = await accountRepo.active().count();
    return {
      candidates: [
        {
          collection: 'account',
          data: { name, openingBalanceMinor: balance, order },
          label: name,
          detail: `Startsaldo ${formatMoney(balance)}`,
          dedupeKey: nameKey(name),
        },
      ],
      notes: [],
    };
  },
  async existingKeys(collection) {
    if (collection === 'transaction') return liveKeysOf(await transactionRepo.active().toArray());
    return new Set((await accountRepo.active().toArray()).map((a) => nameKey(a.name)));
  },
  // Only the bank import has follow-ups (an account form batch must not touch `finance.lastImportUndo`).
  afterCommit: async (batch, rows) =>
    batch.importerId === 'bank' ? afterBankCommit(batch, rows) : 0,
  afterUndo: async (batch) => {
    if (batch.importerId === 'bank') await afterBankUndo(batch);
  },
  async optionChoices(key) {
    if (key !== 'accountId') return [];
    // Opened from the setup assistant before the finance page ever ran: create the defaults.
    // (After the user deleted every account on purpose, the import still asks for one first.)
    await ensureDefaults();
    const accounts = (await accountRepo.active().toArray()).sort((a, b) => a.order - b.order);
    return accounts.map((a) => ({ value: a.id, label: a.name }));
  },
};

export default runtime;
