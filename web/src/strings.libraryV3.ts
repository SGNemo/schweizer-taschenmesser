import { defineBundle } from '@/core/i18n/bundle';
import type { PlatformKind } from '@/core/platform/types';

/**
 * Texts of the libraries in identity v3 (head figures, filters, section counts, detail page) in every UI
 * language. Next to the feature instead of in `strings.ts` (a hotspot).
 */
export const tLibraryV3 = defineBundle(
  {
    eyebrow: 'Bibliothek',
    toolsEyebrow: 'Bibliothek · Werkzeuge',
    figures: {
      label: 'Zahlen der Bibliothek',
      // "3 von 25 an": the count in front is the number switched on (QA 8 O10).
      ofTotal: (total: number) => `von ${total} an`,
      news: 'neu',
    },
    filter: {
      label: 'Anzeigen',
      all: 'Alle',
      active: 'Aktiv',
      off: 'Aus',
      news: 'Neu',
      areaLabel: 'Bereich',
      allAreas: 'Alle Bereiche',
      none: 'Mit diesem Filter ist nichts da.',
      reset: 'Suche und Filter zurücksetzen',
    },
    section: (active: number, total: number) => `${active} von ${total} aktiv`,
    details: 'Details',
    detailsOf: (name: string) => `Details zu ${name}`,
    detail: {
      back: 'Alle Module',
      notFound: 'Dieses Modul gibt es nicht.',
      area: 'Bereich',
      status: 'Status',
      statusOn: 'Aktiv',
      statusOff: 'Aus',
      maturity: 'Reifegrad',
      stable: 'Fertig',
      preview: 'In Arbeit',
      platforms: 'Läuft auf',
      allPlatforms: 'Alle Geräte',
      platformNames: { web: 'Browser', desktop: 'Windows', android: 'Android' } as Record<
        PlatformKind,
        string
      >,
      settings: 'Einstellungen des Moduls',
      widget: 'Skizze der Karte auf der Übersicht',
    },
  },
  {
    en: {
      eyebrow: 'Library',
      toolsEyebrow: 'Library · Tools',
      figures: {
        label: 'Library figures',
        ofTotal: (total: number) => `of ${total} on`,
        news: 'new',
      },
      filter: {
        label: 'Show',
        all: 'All',
        active: 'Active',
        off: 'Off',
        news: 'New',
        areaLabel: 'Area',
        allAreas: 'All areas',
        none: 'Nothing matches this filter.',
        reset: 'Reset search and filter',
      },
      section: (active: number, total: number) => `${active} of ${total} active`,
      details: 'Details',
      detailsOf: (name: string) => `Details of ${name}`,
      detail: {
        back: 'All modules',
        notFound: 'There is no such module.',
        area: 'Area',
        status: 'Status',
        statusOn: 'Active',
        statusOff: 'Off',
        maturity: 'Maturity',
        stable: 'Finished',
        preview: 'In progress',
        platforms: 'Runs on',
        allPlatforms: 'All devices',
        platformNames: { web: 'Browser', desktop: 'Windows', android: 'Android' },
        settings: 'Module settings',
        widget: 'Sketch of the card on the overview',
      },
    },
  },
);
