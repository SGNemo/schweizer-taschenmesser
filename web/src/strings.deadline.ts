import { defineBundle } from '@/core/i18n/bundle';

/** Texts of deadlines and notice periods (subscriptions, documents) in every UI language. */
export const tDeadline = defineBundle(
  {
    noticeLabel: 'Kündigungsfrist',
    unit: 'Einheit',
    units: { days: 'Tage', weeks: 'Wochen', months: 'Monate' },
    hint: 'Ein Monat zählt 30 Tage. Leer lassen, wenn jederzeit kündbar.',
    cancelBy: 'Kündigen bis',
    missed: 'Frist vorbei',
    missedOn: (date: string) => `Frist vorbei am ${date}`,
    missedNote: 'Eine Kündigung gilt jetzt erst für die Zeit danach.',
    missedCalendar: (title: string) => `Frist vorbei: ${title}`,
    missedSummary: (n: number) => (n === 1 ? '1 Frist vorbei' : `${n} Fristen vorbei`),
  },
  {
    en: {
      noticeLabel: 'Notice period',
      unit: 'Unit',
      units: { days: 'days', weeks: 'weeks', months: 'months' },
      hint: 'A month counts as 30 days. Leave empty if it can be cancelled any time.',
      cancelBy: 'Cancel by',
      missed: 'Deadline passed',
      missedOn: (date: string) => `Deadline passed on ${date}`,
      missedNote: 'A cancellation now only applies to the period after.',
      missedCalendar: (title: string) => `Deadline passed: ${title}`,
      missedSummary: (n: number) => (n === 1 ? '1 deadline passed' : `${n} deadlines passed`),
    },
  },
);
