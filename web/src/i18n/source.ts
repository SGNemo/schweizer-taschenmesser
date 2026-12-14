import type { Shape } from '@/core/i18n/shape';
import { de } from '@/strings';
import { deDisk } from '@/strings.disk';
import { deMail } from '@/strings.mail';
import { deFinance } from '@/strings.finance';
import { deAccounts } from '@/strings.accounts';
import { deExchange } from '@/strings.exchange';
import { deLists } from '@/strings.lists';
import { deBudgets } from '@/strings.budgets';
import { deChat } from '@/strings.chat';
import { deRemote } from '@/strings.remote';
import { deMaps } from '@/strings.maps';
import { deImporters } from '@/strings.importers';
import { deVault } from '@/strings.vault';
import { deInvoices } from '@/strings.invoices';
import { deSubscriptions } from '@/strings.subscriptions';
import { deNotes } from '@/strings.notes';
import { deBackup } from '@/strings.backup';
import { deBookmarks } from '@/strings.bookmarks';
import { deDevice } from '@/strings.device';
import { deBrowser } from '@/strings.browser';
import { dePeople } from '@/strings.people';
import { deRoutines } from '@/strings.routines';
import { deHabits } from '@/strings.habits';
import { dePantry } from '@/strings.pantry';
import { deTimetrack } from '@/strings.timetrack';
import { deSystem } from '@/strings.system';
import { deFeeds } from '@/strings.feeds';
import { dePlanner } from '@/strings.planner';
import { deFitness } from '@/strings.fitness';
import { deCalendar } from '@/strings.calendar';
import { deTodos } from '@/strings.todos';
import { deDownloads } from '@/strings.downloads';
import { deOnboarding } from '@/strings.onboarding';
import { deAbout } from '@/strings.about';
import { deNotifications } from '@/strings.notifications';
import { deConnectors } from '@/strings.connectors';
import { deLocalApi } from '@/strings.localApi';
import { deSync } from '@/strings.sync';
import { deFocus } from '@/strings.focus';
import { deAi } from '@/strings.ai';
import { deHelp } from '@/strings.help';

/**
 * The whole German source of the language catalogs: the main `de` object merged with every `strings.<area>.ts`
 * (`localizeArea`, texts off the start path). Catalog parts keep one file per key of this object. Only for catalog
 * types, the catalog check and the pseudo language – never import it into app code (it would pull every area back
 * onto the start path).
 */
export const source = {
  ...de,
  disk: { ...de.disk, ...deDisk },
  mail: { ...de.mail, ...deMail },
  finance: { ...de.finance, ...deFinance },
  accounts: { ...de.accounts, ...deAccounts },
  exchange: { ...de.exchange, ...deExchange },
  lists: { ...de.lists, ...deLists },
  budgets: { ...de.budgets, ...deBudgets },
  chat: { ...de.chat, ...deChat },
  remote: { ...de.remote, ...deRemote },
  maps: { ...de.maps, ...deMaps },
  importers: deImporters,
  vault: { ...de.vault, ...deVault },
  invoices: { ...de.invoices, ...deInvoices },
  subscriptions: { ...de.subscriptions, ...deSubscriptions },
  notes: { ...de.notes, ...deNotes },
  backup: deBackup,
  bookmarks: { ...de.bookmarks, ...deBookmarks },
  device: { ...de.device, ...deDevice },
  browser: { ...de.browser, ...deBrowser },
  people: { ...de.people, ...dePeople },
  routines: { ...de.routines, ...deRoutines },
  habits: { ...de.habits, ...deHabits },
  pantry: { ...de.pantry, ...dePantry },
  timetrack: { ...de.timetrack, ...deTimetrack },
  system: deSystem,
  feeds: { ...de.feeds, ...deFeeds },
  planner: { ...de.planner, ...dePlanner },
  fitness: { ...de.fitness, ...deFitness },
  calendar: { ...de.calendar, ...deCalendar },
  todos: { ...de.todos, ...deTodos },
  downloads: { ...de.downloads, ...deDownloads },
  onboarding: { ...de.onboarding, ...deOnboarding },
  about: { ...de.about, ...deAbout },
  notifications: { ...de.notifications, ...deNotifications },
  connectors: { ...de.connectors, ...deConnectors },
  localApi: { ...de.localApi, ...deLocalApi },
  sync: { ...de.sync, ...deSync },
  focus: { ...de.focus, ...deFocus },
  ai: { ...de.ai, ...deAi },
  help: { ...de.help, ...deHelp },
} as const;

/** Shape every language catalog must have (`i18n/locales/<lang>/index.ts`). */
export type CatalogStrings = Shape<typeof source>;
