import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `feeds` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`meta`) stay in `t.feeds` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/feeds.ts`.
 */
export const deFeeds = {
  title: 'Feeds',
  add: 'Feed eintragen',
  edit: 'Feed bearbeiten',
  remove: 'Entfernen',
  empty: 'Noch keine Feeds',
  emptyHint: 'Drei Vorschläge zum Anfangen. Mehr Quellen findest du unter „Feed eintragen“.',
  suggestions: 'Vorschläge',
  done: 'Fertig',
  listLabel: 'Abonnierte Feeds',
  ungrouped: 'Ohne Gruppe',
  allFeeds: 'Alle Feeds',
  lead: 'Zuletzt hinzugefügt',
  groupsCount: (g: number) => (g === 0 ? '' : g === 1 ? '1 Gruppe' : `${g} Gruppen`),
  importOpml: 'Importieren',
  exportOpml: 'Als OPML exportieren',
  exported: 'OPML gespeichert.',
  opmlTitle: 'Meine Feeds',
  rowMenu: (name: string) => `Aktionen für ${name}`,
  kinds: { articles: 'Artikel', podcast: 'Podcast', video: 'Video' },
  fields: {
    url: 'Adresse des Feeds',
    urlHint: 'Zum Beispiel example.org/feed.xml',
    title: 'Name',
    titleHint: 'Leer lassen: Nemo nimmt den Namen der Website.',
    category: 'Gruppe',
  },
  errors: {
    url: 'Das ist keine Web-Adresse (http oder https).',
    duplicate: 'Diesen Feed hast du schon.',
  },
  find: {
    query: 'Suchen oder Adresse einfügen',
    queryHint: 'Name einer Quelle, ein Thema oder die Adresse einer Website oder eines Feeds.',
    address: 'Diese Adresse',
    addAddress: 'Ohne Vorschau eintragen',
    preview: 'Ansehen',
    noMatch: 'Im Katalog ist dazu nichts. Mit der Adresse der Website klappt es auch.',
  },
  preview: {
    checking: (host: string) => `Schaue bei ${host} nach …`,
    latest: 'Neueste Artikel',
    noItems: 'In diesem Feed stehen gerade keine Artikel.',
    subscribe: 'Abonnieren',
    back: 'Zurück',
    choose: (n: number) => `Diese Seite hat ${n} Feeds. Welchen möchtest du sehen?`,
    none: 'Auf dieser Seite steht kein Feed. Du kannst die Adresse trotzdem eintragen.',
    noProxy: 'Die Vorschau geht in der App oder mit eigenem Sync-Server. Eintragen geht auch so.',
    network: 'Die Seite antwortet gerade nicht. Eintragen geht auch so.',
    anyway: 'Trotzdem eintragen',
    tapHint: 'Ein Tipp auf den Namen zeigt die neuesten Artikel.',
    previewOf: (name: string) => `${name} ansehen`,
  },
  headlines: {
    open: (name: string) => `${name} öffnen`,
    back: 'Alle Feeds',
    refresh: 'Aktualisieren',
    refreshing: 'Wird aktualisiert …',
    website: 'Website öffnen',
    label: 'Schlagzeilen',
    fetched: (age: string) => `Abgerufen ${age}`,
    notFetched: 'Noch nicht abgerufen. „Aktualisieren“ holt die neuesten Schlagzeilen.',
    noItems: 'In diesem Feed stehen gerade keine Artikel.',
    noProxy:
      'Schlagzeilen holt Nemo in der App oder mit eigenem Sync-Server. Die Website ist einen Tipp entfernt.',
    network: 'Der Feed antwortet gerade nicht. Später noch einmal „Aktualisieren“.',
    offline: 'Dieses Gerät ist gerade offline. Mit Netz holt „Aktualisieren“ die Schlagzeilen.',
    notFeed:
      'Unter dieser Adresse steht gerade kein Feed. Ändern lässt sie sich unter „Bearbeiten“.',
    privacy:
      'Nemo holt Schlagzeilen nur, wenn du einen Feed öffnest oder „Aktualisieren“ tippst, und behält sie nur bis zum nächsten Abruf. Gespeichert wird nichts.',
    save: (title: string) => `In die Merkliste: ${title}`,
    saved: 'In der Merkliste gespeichert',
    savedMark: (title: string) => `In der Merkliste: ${title}`,
    media: { audio: 'Folge', video: 'Video' },
    age: {
      now: 'gerade eben',
      minutes: (n: number) => `vor ${n} Min.`,
      hours: (n: number) => `vor ${n} Std.`,
    },
  },
  catalog: {
    label: 'Startkatalog',
    lang: 'Sprache der Quellen',
    langDe: 'Deutsch',
    langEn: 'Englisch',
    categories: {
      news: 'Nachrichten',
      tech: 'Technik',
      science: 'Wissenschaft',
      sport: 'Sport',
      gaming: 'Gaming',
      local: 'Regional',
    },
    add: 'Abonnieren',
    addNamed: (name: string) => `${name} abonnieren`,
    added: 'Abonniert',
    addedToast: (name: string) => `${name} abonniert.`,
  },
  widget: {
    label: 'Feeds',
    /** Context under the feed count: only the groups, never the number again. */
    context: (_n: number, g: number) =>
      g === 0 ? 'ohne Gruppen' : g === 1 ? 'aus 1 Gruppe' : `aus ${g} Gruppen`,
    empty: 'Noch keine Feeds.',
    add: 'Feed eintragen',
  },
} as const;

/** Shape of these texts in every language. */
export type FeedsStrings = Shape<typeof deFeeds>;

/** `feeds` page texts in the current language (catalog part `feeds`, then German). */
export const tFeeds: typeof deFeeds = localizeArea(deFeeds, 'feeds');
