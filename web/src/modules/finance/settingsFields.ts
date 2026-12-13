/** The rows of the module's settings page: a lazy chunk (`settings.fields` loader, core/settings/fields.ts). */
import type { SettingField } from '@/core/modules/types';
import { t } from '@/strings';
import type { CHECK_READY } from './flags';

/** Start-path values, passed in by `settings.ts`: a static import here would split the start chunk. */
export interface FieldDeps {
  CHECK_READY: typeof CHECK_READY;
}

export const fields = ({ CHECK_READY }: FieldDeps): SettingField[] => [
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
];
