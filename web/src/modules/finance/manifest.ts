import { onboarding } from './onboarding';
import { ALL_WIDGET_SIZES, type ModuleManifest } from '@/core/modules/types';
import { migrations } from './migrations';
import { accountSchema, categorySchema, transactionSchema } from './schema';
import { settings } from './settings';
import { t } from '@/strings';
import { CHECK_READY } from './flags';

/** The eye "Werte ausblenden" in the head of both money cards (`WidgetDef.headAction`). */
const hideValuesButton = () => import('./components/HideValuesButton');

const manifest: ModuleManifest = {
  id: 'finance',
  get name() {
    return t.finance.meta.name;
  },
  icon: 'wallet',
  identity: {
    hue: 'teal',
    hue2: 'ocean',
    widget: 'kennzahl',
    head: 'standard',
    tabs: true,
    signature: 'bankCard',
  },
  version: 5,
  get description() {
    return t.finance.meta.description;
  },
  routes: [
    {
      path: '/finance',
      get label() {
        return t.finance.meta.route;
      },
      nav: true,
      component: () => import('./routes/FinancePage'),
    },
  ],
  dataSchema: {
    collections: {
      account: { schema: accountSchema, indexes: ['order'] },
      category: { schema: categorySchema, indexes: ['kind'] },
      transaction: { schema: transactionSchema, indexes: ['accountId', 'date', 'categoryId'] },
    },
  },
  migrations,
  widgets: [
    {
      // "Geld" (finance & saving, direction A): "Noch frei", recording in one grip, budget and goal rows. It took
      // the place of "Diesen Monat" (`finance:month` → `finance:free` in `home/layout.ts`).
      id: 'free',
      get title() {
        return t.finance.card.title;
      },
      defaultSize: 's',
      sizes: ALL_WIDGET_SIZES,
      component: () => import('./widgets/FreeWidget'),
      headAction: hideValuesButton,
    },
    {
      id: 'balance',
      get title() {
        return t.finance.meta.widget;
      },
      defaultSize: 's',
      sizes: ALL_WIDGET_SIZES,
      component: () => import('./widgets/BalanceWidget'),
      headAction: hideValuesButton,
    },
  ],
  aiSchema: () => import('./ai').then((m) => m.aiSchema),
  settings,
  defaultEnabled: true,
  maturity: 'stable',
  seed: { version: 4, dependsOn: [] },
  layout: 'split',
  order: 40,
  area: 'money',
  contributions: {
    onboarding: onboarding,
    quickAdd: [
      {
        id: 'transaction',
        get label() {
          return t.finance.meta.quickAdd;
        },
        to: '/finance?tab=transactions&new=1',
      },
      // "Geht das?" comes with package 2 (`flags.ts`).
      ...(CHECK_READY
        ? [
            {
              id: 'check',
              get label() {
                return t.finance.check.title;
              },
              to: '/finance?check=',
              // A check, not a new entry: Strg+K shows „Passt das?“ without „Neu:“.
              notNewEntry: true,
            },
          ]
        : []),
    ],
    attention: () => import('./attention'),
    services: () => import('./services'),
    headline: () => import('./headline'),
    aiCreateDefaults: () => import('./aiDefaults'),
    aiComputed: () => import('./aiComputed'),
  },
};

export default manifest;
