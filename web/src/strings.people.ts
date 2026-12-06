import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `people` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`meta`) stay in `t.people` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/people.ts`.
 */
export const dePeople = {
  turnsAge: (name: string, age: number) => `${name} wird ${age}`,
  birthdayOf: (name: string) => `Geburtstag: ${name}`,
  /** A gift with a day in the planner (S5): never the gift itself – a surprise. */
  planTitle: (name: string) => `Geschenk für ${name}`,
  planAction: 'Zur Person',
  /** The detail panel of the wide page, and the one verb of the empty list. */
  detailLabel: 'Person im Detail',
  emptyAction: 'Erste Person eintragen',
  title: 'Personen',
  add: 'Person eintragen',
  edit: 'Person bearbeiten',
  name: 'Name',
  hasBirthday: 'Geburtstag eintragen',
  birthdayDate: 'Geburtsdatum',
  yearUnknown: 'Geburtsjahr unbekannt',
  noBirthday: 'Kein Geburtstag',
  invalidDate: 'Bitte ein gültiges Datum eingeben.',
  tags: 'Tags (mit Komma getrennt)',
  note: 'Notiz (optional)',
  turns: (age: number) => `wird ${age}`,
  /** QA 7 K3: the head's figure – the age turned at the next birthday, or the days until it. */
  headLabel: 'Nächster Geburtstag',
  yearsUnit: (age: number) => (age === 1 ? 'Jahr' : 'Jahre'),
  daysUnit: (days: number) => (days === 1 ? 'Tag' : 'Tage'),
  today: 'Heute',
  inDays: (n: number) => `In ${n} Tagen`,
  congratulate: (name: string) => `${name} per WhatsApp gratulieren`,
  wish: (name: string) => `Alles Gute zum Geburtstag, ${name}! 🎂`,
  invalidExtra: 'Bitte Budget als Betrag und Vorlauf als ganze Tage eingeben.',
  phone: 'Telefon (optional)',
  email: 'E-Mail (optional)',
  remindOwn: 'Erinnerung für diese Person (Tage vorher)',
  remindOwnHint: 'Leer lassen, dann gilt die Einstellung des Moduls.',
  budget: 'Geschenkbudget (optional)',
  inbox: {
    title: 'Ideen aus der Merkliste',
    hint: 'Diese Links hast du als Geschenkidee vorgemerkt. Wähle, wofür du sie übernimmst.',
    take: (name: string) => `Für ${name} übernehmen`,
    dismiss: 'Verwerfen',
  },
  wishSubject: 'Alles Gute zum Geburtstag',
  budgetLine: (budget: string, amount: string, over: boolean) =>
    over ? `Budget ${budget}, ${amount} überschritten` : `Budget ${budget}, noch ${amount} übrig`,
  congratsVia: { whatsapp: 'WhatsApp', tel: 'Anrufen', mail: 'E-Mail schreiben' } as Record<
    string,
    string
  >,
  search: 'Personen durchsuchen',
  empty: 'Noch keine Personen.',
  emptyFiltered: 'Nichts gefunden.',
  back: 'Alle Personen',
  deleted: 'Person gelöscht.',
  giftsOpen: (n: number) => (n === 1 ? '1 Geschenk offen' : `${n} Geschenke offen`),
  giftsHeading: 'Geschenke',
  viewLabel: 'Ansicht',
  /** Names what the list shows (everyone, next birthday first); never the h1 "Personen" (M8). */
  viewPeople: 'Geburtstage',
  viewGifts: 'Offene Geschenke',
  giftsNoneOpen: 'Keine offenen Geschenkideen. Alles verschenkt.',
  giftGivenAction: 'Verschenkt',
  giftGivenAria: (what: string) => `„${what}“ als verschenkt markieren`,
  giftGiven: 'Als verschenkt markiert.',
  giftsEmpty: 'Noch keine Geschenkideen für diese Person.',
  addGift: 'Geschenkidee hinzufügen',
  editGift: 'Geschenkidee bearbeiten',
  gift: {
    what: 'Idee',
    occasion: 'Anlass (optional)',
    date: 'Datum des Anlasses (optional)',
    price: 'Preis in € (optional)',
    badPrice: (sample: string) => `Bitte einen Betrag wie ${sample} eingeben.`,
    url: 'Link (optional)',
    note: 'Notiz (optional)',
    status: 'Stand',
    statuses: { idea: 'Idee', bought: 'Gekauft', given: 'Verschenkt' } as Record<string, string>,
    openLink: 'Link öffnen',
    total: (n: number, sum: string) => `${n} Geschenke gekauft oder verschenkt für ${sum}`,
  },
  calendarGift: (who: string, what: string) => `Geschenk für ${who}: ${what}`,
  widgetEmpty: 'Noch keine Personen.',
  widgetSummary: (n: number) => (n === 1 ? '1 Geschenk offen' : `${n} Geschenke offen`),
  widgetSoon: (n: number) =>
    n === 1 ? '1 Geburtstag in 30 Tagen' : `${n} Geburtstage in 30 Tagen`,
} as const;

/** Shape of these texts in every language. */
export type PeopleStrings = Shape<typeof dePeople>;

/** `people` page texts in the current language (catalog part `people`, then German). */
export const tPeople: typeof dePeople = localizeArea(dePeople, 'people');
