import type { Strings } from '@/strings';

export const attention: Strings['attention'] = {
  title: 'Important now',
  hint: 'Overdue, due today and expiring things at the top.',
  invoicesOverdue: (n: number) => (n === 1 ? '1 invoice overdue' : `${n} invoices overdue`),
  invoicesToday: (n: number) => (n === 1 ? '1 invoice due today' : `${n} invoices due today`),
  subscriptionPrice: (name: string, from: string, to: string) =>
    `${name} now costs ${to} instead of ${from}`,
  subscriptionPriceSince: (date: string) => `New price since ${date}`,
  todosToday: (n: number) => (n === 1 ? '1 to-do for today' : `${n} to-dos for today`),
  todoNamed: (name: string, mark?: string) => (mark ? `${name} (${mark})` : name),
  todosMore: (n: number) => (n === 1 ? '1 more' : `${n} more`),
  eventNext: (title: string) => title,
  eventAt: (time: string) => `today at ${time}`,
  budgetOver: (name: string) => `Budget “${name}” exceeded`,
  pantryExpired: (n: number) => (n === 1 ? '1 pantry item expired' : `${n} pantry items expired`),
  pantryLow: (n: number) => (n === 1 ? '1 item running low' : `${n} items running low`),
  pantrySoon: (n: number) =>
    n === 1 ? '1 pantry item expiring soon' : `${n} pantry items expiring soon`,
  docsExpired: (n: number) => (n === 1 ? '1 document expired' : `${n} documents expired`),
  docsSoon: (n: number) => (n === 1 ? '1 document expiring soon' : `${n} documents expiring soon`),
  contractsAct: (n: number) =>
    n === 1 ? '1 notice period ending soon' : `${n} notice periods ending soon`,
  driveFull: (name: string) => `Drive ${name} almost full`,
  updateAvailable: 'Update available',
  backupTitle: 'Save a backup',
  backupNone: 'only in this browser, no backup yet',
  backupLast: (date: string) => `only in this browser, last backup on ${date}`,
  contractsActToday: (n: number) =>
    n === 1 ? '1 notice period ends today' : `${n} notice periods end today`,
  canWait: (n: number) => `Can wait · ${n}`,
  canWaitNote: 'none of this is due today.',
  budgetsWarnFold: (n: number) =>
    n === 1 ? '1 budget almost used up' : `${n} budgets almost used up`,
  priceFold: (n: number) =>
    n === 1 ? '1 subscription with a new price' : `${n} subscriptions with a new price`,
};
