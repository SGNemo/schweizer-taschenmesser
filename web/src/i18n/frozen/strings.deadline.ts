/**
 * Frozen texts (es, fr, pt-BR) of `web/src/strings.deadline.ts`, moved out of the bundle: kept for a re-activation, never
 * imported or shipped (docs/i18n/FROZEN.md). Shape as at the freeze; not type-checked.
 */
export const tDeadline = {
  es: {
    noticeLabel: 'Plazo de preaviso',
    unit: 'Unidad',
    units: { days: 'días', weeks: 'semanas', months: 'meses' },
    hint: 'Un mes cuenta como 30 días. Déjalo vacío si se puede cancelar en cualquier momento.',
    cancelBy: 'Cancelar antes del',
    missed: 'Plazo vencido',
    missedOn: (date: string) => `Plazo vencido el ${date}`,
    missedNote: 'Una cancelación ahora solo vale para el periodo siguiente.',
    missedCalendar: (title: string) => `Plazo vencido: ${title}`,
    missedSummary: (n: number) => (n === 1 ? '1 plazo vencido' : `${n} plazos vencidos`),
  },
  fr: {
    noticeLabel: 'Délai de préavis',
    unit: 'Unité',
    units: { days: 'jours', weeks: 'semaines', months: 'mois' },
    hint: 'Un mois compte pour 30 jours. Laissez vide si la résiliation est possible à tout moment.',
    cancelBy: 'Résilier avant le',
    missed: 'Délai dépassé',
    missedOn: (date: string) => `Délai dépassé le ${date}`,
    missedNote: 'Une résiliation ne vaut désormais que pour la période suivante.',
    missedCalendar: (title: string) => `Délai dépassé : ${title}`,
    missedSummary: (n: number) => (n === 1 ? '1 délai dépassé' : `${n} délais dépassés`),
  },
  'pt-BR': {
    noticeLabel: 'Prazo de aviso',
    unit: 'Unidade',
    units: { days: 'dias', weeks: 'semanas', months: 'meses' },
    hint: 'Um mês conta como 30 dias. Deixe vazio se puder cancelar a qualquer momento.',
    cancelBy: 'Cancelar até',
    missed: 'Prazo vencido',
    missedOn: (date: string) => `Prazo vencido em ${date}`,
    missedNote: 'Um cancelamento agora vale só para o período seguinte.',
    missedCalendar: (title: string) => `Prazo vencido: ${title}`,
    missedSummary: (n: number) => (n === 1 ? '1 prazo vencido' : `${n} prazos vencidos`),
  },
};
