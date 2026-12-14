import { defineBundle } from '@/core/i18n/bundle';

/** Texts of the module identity (module colours switch), every UI language. */
export const tIdentity = defineBundle(
  {
    moduleColors: 'Modulfarben',
    moduleColorsHint:
      'Jedes Modul hat eine eigene Farbe an Symbol, Kopf und Menüeintrag. Aus: alles in Grau und ohne Muster, die Symbole bleiben.',
    options: { on: 'An', off: 'Aus' },
    keywords: ['modulfarbe', 'modulfarben', 'farbe', 'kopf', 'muster', 'symbol'],
    head: {
      hourStrip: (n: number) =>
        n === 0
          ? 'Heute keine Termine mit Uhrzeit'
          : n === 1
            ? 'Heute 1 Termin'
            : `Heute ${n} Termine`,
      week: (n: string) => `KW ${n}`,
    },
  },
  {
    en: {
      moduleColors: 'Module colours',
      moduleColorsHint:
        'Each module has its own colour on icon, head and menu entry. Off: all grey and no patterns, the icons stay.',
      options: { on: 'On', off: 'Off' },
      keywords: ['module colour', 'module colours', 'colour', 'head', 'pattern', 'icon'],
      head: {
        hourStrip: (n: number) =>
          n === 0 ? 'No timed events today' : n === 1 ? '1 event today' : `${n} events today`,
        week: (n: string) => `Week ${n}`,
      },
    },
  },
);
