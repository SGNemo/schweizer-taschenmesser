/**
 * Frozen texts (es, fr, pt-BR) of `web/src/strings.identity.ts`, moved out of the bundle: kept for a re-activation, never
 * imported or shipped (docs/i18n/FROZEN.md). Shape as at the freeze; not type-checked.
 */
export const tIdentity = {
  es: {
    moduleColors: 'Colores de módulo',
    moduleColorsHint:
      'Cada módulo tiene su propio color en el icono, la cabecera y la entrada del menú. Apagado: todo en gris y sin patrones, los iconos se mantienen.',
    options: { on: 'Activado', off: 'Desactivado' },
    keywords: ['color de módulo', 'colores', 'cabecera', 'patrón', 'icono'],
    head: {
      hourStrip: (n: number) =>
        n === 0 ? 'Hoy no hay citas con hora' : n === 1 ? '1 cita hoy' : `${n} citas hoy`,
      week: (n: string) => `Sem. ${n}`,
    },
  },
  fr: {
    moduleColors: 'Couleurs des modules',
    moduleColorsHint:
      'Chaque module a sa propre couleur sur l’icône, l’en-tête et l’entrée du menu. Désactivé : tout en gris et sans motifs, les icônes restent.',
    options: { on: 'Activé', off: 'Désactivé' },
    keywords: ['couleur de module', 'couleurs', 'en-tête', 'motif', 'icône'],
    head: {
      hourStrip: (n: number) =>
        n === 0
          ? 'Aucun rendez-vous à heure fixe aujourd’hui'
          : n === 1
            ? '1 rendez-vous aujourd’hui'
            : `${n} rendez-vous aujourd’hui`,
      week: (n: string) => `Sem. ${n}`,
    },
  },
  'pt-BR': {
    moduleColors: 'Cores dos módulos',
    moduleColorsHint:
      'Cada módulo tem a própria cor no ícone, no cabeçalho e no item do menu. Desligado: tudo em cinza e sem padrões, os ícones ficam.',
    options: { on: 'Ligado', off: 'Desligado' },
    keywords: ['cor do módulo', 'cores', 'cabeçalho', 'padrão', 'ícone'],
    head: {
      hourStrip: (n: number) =>
        n === 0
          ? 'Nenhum compromisso com horário hoje'
          : n === 1
            ? '1 compromisso hoje'
            : `${n} compromissos hoje`,
      week: (n: string) => `Sem. ${n}`,
    },
  },
};
