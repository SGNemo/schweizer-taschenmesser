import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `budgets` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`ext`, `saving`, `meta`) stay in `t.budgets` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/budgets.ts`.
 */
export const deBudgets = {
  /** A budget row near its limit (the card "Geld"); never shown while values are hidden. */
  almostUsed: 'fast aufgebraucht',
  title: 'Budgets & Sparziele',
  tabs: 'Bereich',
  tabBudgets: 'Limits',
  listBudgets: 'Limits',
  tabGoals: 'Sparziele',
  addBudget: 'Limit eintragen',
  editBudget: 'Limit bearbeiten',
  addGoal: 'Sparziel eintragen',
  editGoal: 'Sparziel bearbeiten',
  category: 'Kategorie',
  unknownCategory: 'Gelöschte Kategorie',
  /** The amount field names the period picked below it. */
  limit: { month: 'Limit pro Monat', quarter: 'Limit pro Quartal', year: 'Limit pro Jahr' },
  /** Shown at the limit field when the amount is above the cap (`MAX_LIMIT_MINOR`). */
  limitTooHigh: (max: string) => `Das Limit darf höchstens ${max} betragen.`,
  needFinance: 'Budgets brauchen das Modul „Finanzen“.',
  needFinanceHint:
    'Aktiviere es in der Modul-Bibliothek – die Ausgaben je Kategorie kommen von dort.',
  month: 'Monat',
  prevMonth: 'Vorheriger Monat',
  nextMonth: 'Nächster Monat',
  emptyBudgets: 'Noch keine Limits. Lege fest, wie viel du in einer Kategorie ausgeben willst.',
  emptyGoals: 'Noch keine Sparziele.',
  emptyBudgetAction: 'Erstes Limit eintragen',
  emptyGoalAction: 'Erstes Sparziel eintragen',
  spentOf: (spent: string, limit: string) => `${spent} von ${limit}`,
  left: (amount: string) => `noch ${amount}`,
  over: (amount: string) => `${amount} drüber`,
  goalName: 'Wofür sparst du?',
  target: 'Zielbetrag',
  deadline: 'Bis (optional)',
  until: (date: string) => `bis ${date}`,
  remaining: 'Fehlt noch',
  reached: 'Erreicht',
  perMonth: (amount: string) => `Bis zur Frist: ${amount} pro Monat zurücklegen`,
  deposit: 'Einzahlen',
  depositTitle: (name: string) => `Einzahlung: ${name}`,
  depositIn: 'Einzahlung',
  depositOut: 'Entnahme',
  kind: 'Art',
  history: 'Verlauf',
  historyTitle: (name: string) => `Verlauf: ${name}`,
  noDeposits: 'Noch keine Einzahlungen.',
  widgetEmpty: 'Nichts zu beachten.',
} as const;

/** Shape of these texts in every language. */
export type BudgetsStrings = Shape<typeof deBudgets>;

/** `budgets` page texts in the current language (catalog part `budgets`, then German). */
export const tBudgets: typeof deBudgets = localizeArea(deBudgets, 'budgets');
