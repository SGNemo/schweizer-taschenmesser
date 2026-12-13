import { onboarding } from './onboarding';
import { ALL_WIDGET_SIZES, type ModuleManifest } from '@/core/modules/types';
import { migrations } from './migrations';
import { subscriptionSchema } from './schema';
import { settings } from './settings';
import { t } from '@/strings';

const manifest: ModuleManifest = {
  id: 'subscriptions',
  get name() {
    return t.subscriptions.meta.name;
  },
  icon: 'repeat',
  identity: {
    hue: 'indigo',
    hue2: 'cobalt',
    widget: 'faellig',
    head: 'standard',
    signature: 'cycle',
    // The page has views „Abos | Übersicht“: the head keeps the tab row from the first paint.
    tabs: true,
  },
  version: 8,
  get description() {
    return t.subscriptions.meta.description;
  },
  routes: [
    {
      path: '/subscriptions',
      get label() {
        return t.subscriptions.meta.route;
      },
      nav: true,
      component: () => import('./routes/SubscriptionsPage'),
    },
  ],
  dataSchema: {
    collections: {
      subscription: { schema: subscriptionSchema, indexes: ['startDate'] },
    },
  },
  migrations,
  widgets: [
    {
      id: 'next',
      get title() {
        return t.subscriptions.meta.widget;
      },
      defaultSize: 'm',
      sizes: ALL_WIDGET_SIZES,
      component: () => import('./widgets/NextChargesWidget'),
    },
  ],
  aiSchema: () => import('./ai').then((m) => m.aiSchema),
  settings,
  defaultEnabled: true,
  maturity: 'stable',
  seed: { version: 3, dependsOn: ['finance'] },
  layout: 'wide',
  order: 60,
  area: 'money',
  automation: () => import('./automation'),
  contributions: {
    // Open things for the planner (read only; nothing is written back).
    plannable: () => import('./plannable'),
    pile: () => import('./pile'),
    pileAreas: ['money'],
    // Its panel under an expanded plan row (planner hub 2, package 4b): the first cancel step.
    planPanel: () => import('./components/PlanPanel'),
    linkTarget: () => import('./linkTarget'),
    onboarding: onboarding,
    quickAdd: [
      {
        id: 'subscription',
        get label() {
          return t.subscriptions.meta.quickAdd;
        },
        to: '/subscriptions?new=1',
      },
    ],
    calendarItems: () => import('./calendar'),
    notifications: () => import('./notifications'),
    attention: () => import('./attention'),
    aiComputed: () => import('./aiComputed'),
  },
};

export default manifest;
