import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `subscriptions` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`ext`, `meta`) stay in `t.subscriptions` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/subscriptions.ts`.
 */
export const deSubscriptions = {
  /** The first cancel step of the module (planner hub 2, package 4b; COPY X10, X11, X16). */
  cancelStep: {
    cancelledOn: 'Gekündigt am …',
    dayLabel: 'Gekündigt am',
    keep: 'Läuft weiter',
    note: 'Vermerken',
    noted: 'Als gekündigt vermerkt.',
    kept: 'Läuft weiter, Frist erledigt.',
    by: (day: string) => `Kündigen bis ${day}`,
    title: (name: string) => `${name} kündigen?`,
  },
  importDetail: (amount: string, rhythm: string, next: string) =>
    `${amount} · ${rhythm} · nächste Abbuchung ${next}`,
  cancelTitle: (name: string) => `Kündigungsfrist endet: ${name}`,
  cancelBody: (last: string, amount: string, charge: string) =>
    `Letzter Tag: ${last} – sonst ${amount} am ${charge}`,
  cancelCalendar: (name: string) => `Kündigungsfrist: ${name}`,
  title: 'Abos',
  add: 'Abo eintragen',
  edit: 'Abo bearbeiten',
  name: 'Name',
  planTitle: (name: string) => `${name} kündigen`,
  planTrialTitle: (name: string) => `${name}: Probezeit endet`,
  planAction: 'Kündigen …',
  firstCharge: 'Abbuchung am',
  noticeDays: 'Kündigungsfrist (Tage vor Abbuchung)',
  noticeHint: 'Leer lassen, wenn jederzeit kündbar.',
  active: 'Aktiv',
  paused: 'Pausiert',
  pause: 'Pausieren',
  resume: 'Fortsetzen',
  empty:
    'Noch keine Abos. Trag eines ein, dann siehst du, was es kostet und bis wann du kündigen kannst.',
  emptyAction: 'Erstes Abo eintragen',
  perMonth: 'Pro Monat',
  perYear: 'Pro Jahr',
  nextCharge: 'Nächste Abbuchung',
  cancelBy: 'Kündigen bis',
  ended: 'Beendet',
  cancelledTo: 'Gekündigt zum (optional)',
  cancelledToHint: 'Danach gibt es keine Abbuchungen und Fristen mehr.',
  cancelledBadge: (date: string) => `Gekündigt zum ${date}`,
  priceHistory: 'Preisverlauf',
  priceChange: (date: string, from: string, to: string, pct: number) =>
    `${date}: ${from} → ${to} (${pct > 0 ? '+' : ''}${pct} %)`,
  priceUp: (pct: number) => `Preis erhöht (+${pct} %)`,
  every: 'Intervall',
  widgetEmpty: 'Keine aktiven Abos.',
  monthlyCost: (v: string) => `≙ ${v} pro Monat`,
} as const;

/** Shape of these texts in every language. */
export type SubscriptionsStrings = Shape<typeof deSubscriptions>;

/** `subscriptions` page texts in the current language (catalog part `subscriptions`, then German). */
export const tSubscriptions: typeof deSubscriptions = localizeArea(
  deSubscriptions,
  'subscriptions',
);
