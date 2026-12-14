import { onboarding } from './onboarding';
import { ALL_WIDGET_SIZES, type ModuleManifest } from '@/core/modules/types';
import { migrations } from './migrations';
import { invoiceSchema } from './schema';
import { settings } from './settings';
import { t } from '@/strings';

const manifest: ModuleManifest = {
  id: 'invoices',
  requires: ['finance'],
  get name() {
    return t.invoices.meta.name;
  },
  icon: 'receipt',
  identity: {
    hue: 'ocean',
    hue2: 'sky',
    widget: 'faellig',
    head: 'standard',
    tabs: true,
    signature: 'bill',
  },
  version: 6,
  get description() {
    return t.invoices.meta.description;
  },
  routes: [
    {
      path: '/invoices',
      get label() {
        return t.invoices.meta.route;
      },
      nav: true,
      component: () => import('./routes/InvoicesPage'),
    },
  ],
  dataSchema: {
    collections: {
      invoice: { schema: invoiceSchema, indexes: ['dueDate', 'status'] },
    },
  },
  migrations,
  widgets: [
    {
      id: 'due',
      get title() {
        return t.invoices.meta.widget;
      },
      defaultSize: 'm',
      sizes: ALL_WIDGET_SIZES,
      component: () => import('./widgets/DueInvoicesWidget'),
    },
  ],
  aiSchema: () => import('./ai').then((m) => m.aiSchema),
  settings,
  defaultEnabled: true,
  maturity: 'stable',
  seed: { version: 2, dependsOn: ['finance'] },
  layout: 'split',
  order: 50,
  area: 'money',
  automation: () => import('./automation'),
  contributions: {
    // Open things for the planner (read only; nothing is written back).
    plannable: () => import('./plannable'),
    pile: () => import('./pile'),
    pileAreas: ['money'],
    // Its panel under an expanded plan row (planner hub 2, package 4b): the pay step as one line.
    planPanel: () => import('./components/PlanPanel'),
    // What a link to one of these says about its target (alive, gone); read through `resolveLink` only.
    linkTarget: () => import('./linkTarget'),
    attention: () => import('./attention'),
    services: () => import('./services'),
    onboarding: onboarding,
    quickAdd: [
      {
        id: 'invoice',
        get label() {
          return t.invoices.meta.quickAdd;
        },
        to: '/invoices?new=1',
      },
    ],
    calendarItems: () => import('./calendar'),
    notifications: () => import('./notifications'),
    aiComputed: () => import('./aiComputed'),
    aiActionHandlers: () => import('./aiActionHandlers'),
  },
};

export default manifest;
