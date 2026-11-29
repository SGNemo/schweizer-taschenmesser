import { z } from 'zod';
import type { ModuleSettings } from '@/core/modules/types';
import { t } from '@/strings';
import { CHECK_READY } from './flags';

export const settingsSchema = z.object({
  forecastHorizon: z.enum(['month', '30', '90']),
  /** Book the due charges of subscriptions as expenses (off by default: bank imports usually bring them). */
  bookSubscriptions: z.boolean(),
  /** "Geht das?" on the card "Geld" (finance & saving package 2 shows the switch and the button). */
  checkOnCard: z.boolean(),
});

export type FinanceSettings = z.output<typeof settingsSchema>;

/*
 * `includeOpenInvoices` / `includeSubscriptions` are gone: "Noch frei" always counts both (one formula, CONCEPT §8).
 * Stored values are ignored (the schema drops unknown keys).
 */
export const settings: ModuleSettings = {
  schema: settingsSchema,
  defaults: {
    forecastHorizon: 'month',
    bookSubscriptions: false,
    checkOnCard: true,
  },
  blockTitles: {
    get display() {
      return t.finance.settings.group;
    },
  },
  extra: [
    // The link rows to the Merkliste's switches (and Budgets') right after "Geht das?".
    { after: 'checkOnCard', component: () => import('./components/SpendHelpLinks') },
    // "Ordner für Bank-Exporte" (package 4b, desktop only; the row draws nothing elsewhere).
    { after: 'forecastHorizon', component: () => import('./components/BankFolderRow') },
    // "Zahlungen aus Benachrichtigungen" (package 5, Android APK only; the row draws nothing elsewhere).
    { after: 'forecastHorizon', component: () => import('./notes/NotesRow') },
  ],
  fields: [
    {
      key: 'bookSubscriptions',
      get label() {
        return t.finance.ext.settings.bookSubscriptions;
      },
      type: 'boolean',
      get help() {
        return t.finance.ext.settings.bookSubscriptionsHelp;
      },
    },
    {
      key: 'forecastHorizon',
      get label() {
        return t.finance.ext.settings.forecastHorizon;
      },
      type: 'select',
      get options() {
        return [
          { value: 'month', label: t.finance.ext.settings.month },
          { value: '30', label: t.finance.ext.settings.d30 },
          { value: '90', label: t.finance.ext.settings.d90 },
        ];
      },
    },
    ...(CHECK_READY
      ? [
          {
            key: 'checkOnCard',
            get label() {
              return t.finance.settings.check;
            },
            get help() {
              return t.finance.settings.checkHint;
            },
            type: 'boolean' as const,
            // Its own block "Hilfen vor dem Ausgeben" (COPY §10), linked from "Fokus & Aufmerksamkeit".
            group: 'display' as const,
          },
        ]
      : []),
  ],
};
