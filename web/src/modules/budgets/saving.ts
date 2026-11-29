/**
 * Saving (finance & saving CONCEPT §6, hand-off 03): gathers what the proposal and the rest need, stores the answers
 * and makes deposits – with the transfer in Finanzen when the goal's money lies on another account. Reads only
 * `finance/public.ts` (never `freeToSpend()`, no circle).
 */
import { getMeta, setMeta } from '@/core/db/metaKv';
import type { Stored } from '@/core/db/types';
import { bus } from '@/core/events';
import { currencyOf, DEFAULT_CURRENCY, formatMoney } from '@/core/money';
import { getSettings, updateSettings } from '@/core/settings/settings';
import { undoableWithToast } from '@/core/undo/withToast';
import { getHideValues } from '@/core/focus/hideValues';
import { HIDDEN_AMOUNT } from '@/core/focus/maskAmounts';
import { loadModuleStates } from '@/core/modules/activation';
// Sanctioned cross-module read access (see CLAUDE.md): finance/public only.
import {
  lastArrivedIncome,
  listAccounts,
  mainIncomeName,
  periodRest,
} from '@/modules/finance/public';
import { t } from '@/strings';
import {
  answered,
  proposalFor,
  restFor,
  type Proposal,
  type ProposalAnswers,
  type ProposalGoal,
  type RestOffer,
} from './proposal';
import { depositRepo, goalRepo } from './repo';
import { ELSEWHERE, type Goal } from './schema';
import { DEFAULTS, settingsSchema, SETTINGS_SCOPE, type BudgetSettings } from './settings';

/** Device-local: the income whose rest was answered on this device (the rest itself is device-local). */
export const REST_ANSWERED_KEY = 'budgets.restAnswered';
/** Device-local: goal ids whose "Geschafft." was shown once. */
export const REACHED_SHOWN_KEY = 'budgets.reachedShown';

export interface Account {
  id: string;
  name: string;
  counts: boolean;
  currency: string;
}

/** The main spending account: the first counting account of the main currency (hand-off 03). */
export const mainSpendingAccount = (accounts: readonly Account[]): Account | undefined =>
  accounts.find((a) => a.counts);

/**
 * The transfer a deposit into `goal` books, or undefined: only when the goal's money lies on another own account of
 * the main currency than the main spending account (no account, „Woanders“, the same account, another currency: none).
 */
export function transferFor(
  goal: Pick<Goal, 'accountId' | 'currency'>,
  accounts: readonly Account[],
): { from: Account; to: Account } | undefined {
  if (!goal.accountId || goal.accountId === ELSEWHERE) return undefined;
  const from = mainSpendingAccount(accounts);
  const to = accounts.find((a) => a.id === goal.accountId);
  if (!from || !to || from.id === to.id) return undefined;
  // listAccounts() holds the main currency only; a goal in another currency never moves money there.
  if (currencyOf(goal) !== to.currency) return undefined;
  return { from, to };
}

const answersOf = (s: BudgetSettings): ProposalAnswers => ({
  proposalIncomeId: s.proposalIncomeId,
  answeredGoalIds: s.answeredGoalIds,
  answeredIncomeId: s.answeredIncomeId,
  answeredMonth: s.answeredMonth,
});

const loadPrefs = () => getSettings(SETTINGS_SCOPE, settingsSchema, DEFAULTS);

export interface SavingState {
  income: { id: string; date: string } | null;
  incomeName: string;
  currency: string;
  accounts: Account[];
  goals: Stored<Goal>[];
  progress: ProposalGoal[];
  proposal?: Proposal;
  rest?: RestOffer;
}

/** Everything the proposal and the rest need, from the stores; none of it while Finanzen is off. */
export async function loadSaving(today: string): Promise<SavingState | undefined> {
  const states = await loadModuleStates();
  if (!states.finance) return undefined;
  const [prefs, goals, deposits, income, accounts, incomeName, rest, restAnswered] =
    await Promise.all([
      loadPrefs(),
      goalRepo.active().toArray(),
      depositRepo.active().toArray(),
      lastArrivedIncome(),
      listAccounts(),
      mainIncomeName(),
      periodRest(),
      getMeta<string>(REST_ANSWERED_KEY),
    ]);
  const saved = new Map<string, number>();
  for (const d of deposits) saved.set(d.goalId, (saved.get(d.goalId) ?? 0) + d.amountMinor);
  const progress: ProposalGoal[] = goals.map((g) => ({
    id: g.id,
    name: g.name,
    targetMinor: g.targetMinor,
    monthlyRateMinor: g.monthlyRateMinor,
    savedMinor: saved.get(g.id) ?? 0,
    currency: currencyOf(g),
  }));
  // The main currency: the accounts' (listAccounts() lists that one only); euro without an account.
  const currency = accounts[0]?.currency ?? DEFAULT_CURRENCY;
  return {
    income,
    incomeName,
    currency,
    accounts,
    goals,
    progress,
    proposal: prefs.proposeOnIncome
      ? proposalFor({ income, goals: progress, answers: answersOf(prefs), currency, today })
      : undefined,
    rest: prefs.proposeRest
      ? restFor({ income, rest, goals: progress, currency, answeredIncomeId: restAnswered })
      : undefined,
  };
}

/** Stores one answer to the proposal; `all` closes the income ("Diesen Monat nicht"). Returns the answers before. */
export async function answerProposal(
  proposal: Proposal,
  today: string,
  all: boolean,
): Promise<ProposalAnswers> {
  let before: ProposalAnswers = answersOf(DEFAULTS);
  await updateSettings(SETTINGS_SCOPE, (values) => {
    const current = settingsSchema.safeParse({ ...DEFAULTS, ...values });
    const prefs = current.success ? current.data : DEFAULTS;
    before = answersOf(prefs);
    return { ...answered(before, proposal, today, all) };
  });
  return before;
}

/** Puts the answers back (the proposal's "Rückgängig"). */
export const restoreAnswers = (answers: ProposalAnswers): Promise<void> =>
  updateSettings(SETTINGS_SCOPE, () => ({ ...answers }));

export interface DepositInput {
  goal: Pick<Stored<Goal>, 'id' | 'name' | 'accountId' | 'currency'>;
  amountMinor: number;
  date: string;
  /** Book the transfer as well (the dialog's ticked line; the proposal and the rest always when one applies). */
  transfer: boolean;
  accounts: readonly Account[];
}

/** Takes a deposit back: the deposit goes and Finanzen removes the transfer of the same id. */
export async function removeDeposit(id: string): Promise<void> {
  if (await depositRepo.get(id)) await depositRepo.remove(id);
  await bus.emit('transfer.requested', {
    id,
    fromAccountId: '',
    toAccountId: '',
    amountMinor: 0,
    date: '',
    undo: true,
  });
}

/**
 * Creates the deposit (a withdrawal when the amount is negative) and, for a positive one with `transfer`, asks
 * Finanzen to book the transfer with the deposit's id (idempotent there). Returns the deposit id.
 */
export async function makeDeposit(p: DepositInput): Promise<string> {
  const row = await depositRepo.create({
    goalId: p.goal.id,
    amountMinor: p.amountMinor,
    date: p.date,
  });
  const move = p.transfer && p.amountMinor > 0 ? transferFor(p.goal, p.accounts) : undefined;
  if (move)
    await bus.emit('transfer.requested', {
      id: row.id,
      fromAccountId: move.from.id,
      toAccountId: move.to.id,
      amountMinor: p.amountMinor,
      date: p.date,
    });
  return row.id;
}

/** The amount for a toast: masked while "Werte ausblenden" is on (every toast with an amount masks it). */
export async function toastAmount(minor: number, currency: string): Promise<string> {
  return (await getHideValues()) ? HIDDEN_AMOUNT : formatMoney(minor, currency);
}

/** A deposit from the dialog, with the toast "{amount} zu {goal} gelegt" and "Rückgängig" (deposit and transfer). */
export async function depositWithToast(p: DepositInput): Promise<void> {
  const amount = await toastAmount(Math.abs(p.amountMinor), currencyOf(p.goal));
  const message =
    p.amountMinor > 0
      ? t.budgets.saving.deposit.toast(amount, p.goal.name)
      : `${t.budgets.saving.goal.withdrawn} · ${amount}`;
  let id = '';
  await undoableWithToast(
    message,
    message,
    async () => {
      id = await makeDeposit(p);
    },
    () => removeDeposit(id),
  );
}

/* ---- The card's line after an answer: in memory, until the next start (no timer) ---- */

export interface RecentAnswer {
  kind: 'propose' | 'rest';
  incomeId: string;
  goalId: string;
  goalName: string;
  depositId: string;
  amountMinor: number;
  currency: string;
  /** The proposal's answers before (put back on "Rückgängig"). */
  before?: ProposalAnswers;
}

let recent: RecentAnswer | undefined;
export const recentAnswer = (): RecentAnswer | undefined => recent;
export const setRecentAnswer = (r: RecentAnswer | undefined): void => {
  recent = r;
};

/** "Zurücklegen": the deposit of the proposed amount (date today) and the answer; the card then shows one line. */
export async function acceptProposal(state: SavingState, today: string): Promise<void> {
  const proposal = state.proposal;
  if (!proposal) return;
  const goal = state.goals.find((g) => g.id === proposal.goalId);
  if (!goal) return;
  const depositId = await makeDeposit({
    goal,
    amountMinor: proposal.amountMinor,
    date: today,
    transfer: true,
    accounts: state.accounts,
  });
  recent = {
    kind: 'propose',
    incomeId: proposal.incomeId,
    goalId: goal.id,
    goalName: goal.name,
    depositId,
    amountMinor: proposal.amountMinor,
    currency: currencyOf(goal),
    before: answersOf(DEFAULTS),
  };
  recent.before = await answerProposal(proposal, today, isLastGoal(state, proposal));
}

/** After this answer no other goal with a rate waits for this income. */
function isLastGoal(state: SavingState, proposal: Proposal): boolean {
  return !state.progress.some(
    (g) =>
      g.id !== proposal.goalId &&
      g.currency === state.currency &&
      g.monthlyRateMinor &&
      g.savedMinor < g.targetMinor,
  );
}

/** "Anderer Betrag": the answer is stored; the deposit dialog opens with the rate. */
export async function otherAmount(state: SavingState, today: string): Promise<void> {
  if (state.proposal)
    await answerProposal(state.proposal, today, isLastGoal(state, state.proposal));
}

/** "Diesen Monat nicht": stores the answer for this income; nothing else, no toast. */
export async function declineProposal(state: SavingState, today: string): Promise<void> {
  if (state.proposal) await answerProposal(state.proposal, today, true);
}

/** "Für ‹goal›" of the rest: the rest goes into that goal (with the transfer where one applies). */
export async function restInto(state: SavingState, goalId: string, today: string): Promise<void> {
  const rest = state.rest;
  const goal = state.goals.find((g) => g.id === goalId);
  if (!rest || !goal) return;
  const depositId = await makeDeposit({
    goal,
    amountMinor: rest.amountMinor,
    date: today,
    transfer: true,
    accounts: state.accounts,
  });
  recent = {
    kind: 'rest',
    incomeId: rest.incomeId,
    goalId,
    goalName: goal.name,
    depositId,
    amountMinor: rest.amountMinor,
    currency: currencyOf(goal),
  };
  await setMeta(REST_ANSWERED_KEY, rest.incomeId);
}

/** "Lassen": the rest is not offered again for this income on this device. */
export async function leaveRest(state: SavingState): Promise<void> {
  if (state.rest) await setMeta(REST_ANSWERED_KEY, state.rest.incomeId);
}

/** "Rückgängig" on the card's line: the deposit and its transfer go; the question comes back. */
export async function undoRecent(): Promise<void> {
  const r = recent;
  if (!r) return;
  recent = undefined;
  await removeDeposit(r.depositId);
  if (r.kind === 'propose' && r.before) await restoreAnswers(r.before);
  if (r.kind === 'rest') await setMeta(REST_ANSWERED_KEY, '');
}
