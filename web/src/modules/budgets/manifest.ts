import { noOnboarding } from '@/core/importer/types';
import { ALL_WIDGET_SIZES, type ModuleManifest } from '@/core/modules/types';
import { migrations } from './migrations';
import { budgetSchema, depositSchema, goalSchema } from './schema';
import { settings } from './settings';
import { t } from '@/strings';

const manifest: ModuleManifest = {
  id: 'budgets',
  requires: ['finance'],
  get name() {
    return t.budgets.meta.name;
  },
  icon: 'piggy',
  identity: {
    hue: 'lime',
    hue2: 'moss',
    widget: 'fortschritt',
    head: 'standard',
    tabs: true,
    signature: 'envelope',
  },
  version: 5,
  get description() {
    return t.budgets.meta.description;
  },
  routes: [
    {
      path: '/budgets',
      get label() {
        return t.budgets.meta.route;
      },
      nav: true,
      component: () => import('./routes/BudgetsPage'),
    },
  ],
  dataSchema: {
    collections: {
      budget: { schema: budgetSchema, indexes: ['categoryId'] },
      goal: { schema: goalSchema, indexes: ['deadline'] },
      deposit: { schema: depositSchema, indexes: ['goalId', 'date'] },
    },
  },
  migrations,
  widgets: [
    {
      id: 'overview',
      get title() {
        return t.budgets.meta.widget;
      },
      defaultSize: 'm',
      sizes: ALL_WIDGET_SIZES,
      component: () => import('./widgets/OverviewWidget'),
    },
  ],
  aiSchema: () => import('./ai').then((m) => m.aiSchema),
  settings,
  defaultEnabled: false,
  maturity: 'stable',
  seed: { version: 3, dependsOn: ['finance'] },
  layout: 'wide',
  order: 130,
  area: 'money',
  contributions: {
    attention: () => import('./attention'),
    reserves: () => import('./reserves'),
    moneyRows: () => import('./moneyRows'),
    pile: () => import('./pile'),
    pileAreas: ['money'],
    planPanel: () => import('./components/PlanPanel'),
    onboarding: noOnboarding,
    quickAdd: [
      {
        id: 'goal',
        get label() {
          return t.budgets.meta.quickAdd;
        },
        to: '/budgets?tab=goals&new=1',
      },
    ],
  },
};

export default manifest;
