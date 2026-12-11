import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `bookmarks` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`meta`, `groupings`, `viewList`, `viewCards`, `sorts`, `reader`) stay in `t.bookmarks` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/bookmarks.ts`.
 */
export const deBookmarks = {
  /** The Merkliste's panel in the planner (planner hub 2, package 4a; COPY X13). */
  panel: {
    openInBrowser: 'Im Browser öffnen',
  },
  title: 'Merkliste',
  add: 'Merkzettel eintragen',
  edit: 'Merkzettel bearbeiten',
  url: 'Adresse (Link)',
  urlInvalid: 'Bitte eine gültige http(s)-Adresse eingeben.',
  kind: 'Art',
  /** The head counts what to pick next, never what waits (CONCEPT ui-ideas-2026-12 §2, no debt counter). */
  figureNext: 'als Nächstes',
  figureWeekend: 'fürs Wochenende',
  kinds: {
    link: 'Link',
    read: 'Lesen',
    watch: 'Film/Serie',
    book: 'Buch',
    place: 'Ort',
    buy: 'Kaufen',
    try: 'Ausprobieren',
    idea: 'Idee',
    other: 'Sonstiges',
  } as Record<string, string>,
  allKinds: 'Alle Arten',
  tags: 'Tags',
  tagsHint: 'Mit Komma trennen, z. B. Rezept, Urlaub',
  filterTags: 'Nach Tag filtern',
  search: 'Merkliste durchsuchen',
  view: 'Status',
  views: { open: 'Offen', done: 'Erledigt', all: 'Alle' },
  tabsLabel: 'Ansicht',
  tabList: 'Merkzettel',
  tabLinks: 'Lesezeichen',
  addLink: 'Lesezeichen eintragen',
  linksWidgetEmpty: 'Noch keine Lesezeichen.',
  linksContext: (n: number, groups: number) =>
    `${n === 1 ? '1 Lesezeichen' : `${n} Lesezeichen`}${groups === 0 ? '' : ` · ${groups === 1 ? 'in 1 Gruppe' : `in ${groups} Gruppen`}`}`,
  noGroup: 'Ohne Gruppe',
  linksEmpty:
    'Noch keine Lesezeichen. Hier liegen die paar Links, die du täglich brauchst, gruppiert über den ersten Tag. Die Lesezeichen deines Browsers ersetzt das nicht.',
  empty:
    'Noch nichts gemerkt. Hier sammelst du, was du dir anschauen, lesen, kaufen oder ausprobieren willst.',
  emptyAction: 'Merkzettel eintragen',
  emptyFiltered: 'Nichts gefunden.',
  open: 'Link öffnen',
  done: 'Erledigt',
  /** Done as a verb of the kind (package M1): the card's button, the swipe and the menu say what was done. */
  doneVerbs: {
    link: 'Erledigt',
    read: 'Gelesen',
    watch: 'Gesehen',
    book: 'Gelesen',
    place: 'Besucht',
    buy: 'Gekauft',
    try: 'Ausprobiert',
    idea: 'Erledigt',
    other: 'Erledigt',
  } as Record<string, string>,
  doneVerbNamed: (verb: string, title: string) => `${verb}: ${title}`,
  /** A card's name: its title, then its kind (the shelf's heading says the kind, the card's name keeps it, QA 8 M10). */
  cardName: (title: string, kind: string) => `${title}, ${kind}`,
  /** The shelf's ‹ › with a mouse (QA 8 M10). */
  shelfNext: (shelf: string) => `Weiter in ${shelf}`,
  shelfBack: (shelf: string) => `Zurück in ${shelf}`,
  widgetEmpty: 'Nichts gemerkt.',
  moreOptions: 'Weitere Optionen',
  groupBy: 'Gruppieren nach',
  recent: { today: 'Heute', week: 'Letzte 7 Tage', older: 'Früher' },
  asGift: 'Als Geschenkidee',
  giftSent: 'Als Geschenkidee vorgemerkt. Du findest sie bei der Person.',
  giftOff: 'Dafür braucht es das Modul „Personen“, das gerade ausgeschaltet ist.',
  copyLink: 'Link kopieren',
  linkCopied: 'Link kopiert.',
  showing: (what: string) => `Gefiltert: ${what}`,
  showAll: 'Alle anzeigen',
  sortBy: 'Sortieren nach',
  statuses: { open: 'Offen', started: 'Angefangen', done: 'Erledigt' },
  duplicate: (title: string, status: string) =>
    `Schon gemerkt: „${title}“${status ? ` (${status})` : ''}. Du kannst trotzdem speichern.`,
  duplicateOpen: 'Vorhandenen öffnen',
  sharedPreview: 'Vorschau von der Seite holen',
  sharedPreviewHint:
    'Holt beim Speichern einmal Titel, Beschreibung und ein kleines Bild von dieser Seite, ohne Anmeldung und ohne Cookies.',
  previewFetch: 'Vorschau von der Seite holen',
  previewFetched: 'Vorschau geholt. Die Pinnwand zeigt sie.',
  previewNone: 'Für diese Seite kam gerade keine Vorschau zurück.',
  previewUnavailable:
    'Im Browser braucht die Vorschau deinen Sync-Server. Die Desktop- und die Android-App holen sie selbst.',
  planAdd: 'In den Plan',
  planRemove: 'Aus dem Plan nehmen',
  planAdded: 'Steht jetzt im Plan.',
  planRemoved: 'Aus dem Plan genommen. Der Merkzettel bleibt.',
  inPlan: 'im Plan',
  planTitle: (kind: string, title: string) => (kind ? `${kind}: ${title}` : title),
  widgetNext: 'Als Nächstes · such dir eins aus',
  widgetWeekend: 'Fürs Wochenende · such dir eins aus',
  markStarted: 'Als angefangen markieren',
  markOpen: 'Wieder öffnen',
  markDone: 'Als erledigt markieren',
  /** Bedenkzeit (finance & saving package 2, COPY §5). */
  think: {
    toast: (day: string) => `Auf der Bedenkzeit-Liste bis ${day}`,
    view: 'Ansehen',
    group: 'Bedenkzeit',
    until: (day: string) => `Bedenkzeit bis ${day}`,
    over: 'Bedenkzeit vorbei',
    ask: 'Noch wichtig?',
    letGo: 'Doch nicht',
    letGoToast: (name: string) => `${name}: nicht gekauft`,
    longer: 'Länger überlegen',
    longerToast: (day: string) => `Weiter überlegen bis ${day}`,
    notBought: 'nicht gekauft',
    price: 'Preis (optional)',
    time: 'Bedenkzeit',
    options: { day: '1 Tag', week: '1 Woche', month: '1 Monat', none: 'keine' },
    kept: (name: string, amount: string) => `Zuletzt nicht gekauft: ${name} · ${amount} behalten`,
    keptNoPrice: (name: string) => `Zuletzt nicht gekauft: ${name}`,
    toGoal: 'In ein Sparziel legen',
    notifyTitle: (name: string) => `Bedenkzeit vorbei: ${name}`,
    notifyTitleMany: (n: number) => `Bedenkzeit vorbei: ${n} Dinge`,
    notifyBody: 'Noch wichtig? Du entscheidest in Ruhe.',
    notifyHidden: 'Bedenkzeit vorbei: eine Sache auf der Liste',
    menu: (name: string) => `${name}: weitere Aktionen`,
    count: (n: number) => (n === 1 ? '1 Eintrag' : `${n} Einträge`),
    priceInvalid: 'Das habe ich nicht als Betrag gelesen. Ein Betrag wie 60,00 reicht.',
  },
} as const;

/** Shape of these texts in every language. */
export type BookmarksStrings = Shape<typeof deBookmarks>;

/** `bookmarks` page texts in the current language (catalog part `bookmarks`, then German). */
export const tBookmarks: typeof deBookmarks = localizeArea(deBookmarks, 'bookmarks');
