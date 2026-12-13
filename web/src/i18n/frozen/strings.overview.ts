/**
 * Frozen texts (es, fr, pt-BR) of `web/src/strings.overview.ts`, moved out of the bundle: kept for a re-activation, never
 * imported or shipped (docs/i18n/FROZEN.md). Shape as at the freeze; not type-checked.
 */
export const tOverview = {
  es: {
    greeting: {
      morning: 'Buenos días',
      day: 'Buenas tardes',
      evening: 'Buenas noches',
      night: 'Hola',
    },
    weatherAria: (text: string) => `Tiempo: ${text}`,
  },
  fr: {
    greeting: {
      morning: 'Bonjour',
      day: 'Bon après-midi',
      evening: 'Bonsoir',
      night: 'Bonsoir',
    },
    weatherAria: (text: string) => `Météo : ${text}`,
  },
  'pt-BR': {
    greeting: { morning: 'Bom dia', day: 'Boa tarde', evening: 'Boa noite', night: 'Olá' },
    weatherAria: (text: string) => `Clima: ${text}`,
  },
};
