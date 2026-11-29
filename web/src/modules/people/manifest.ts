import { ALL_WIDGET_SIZES, type ModuleManifest } from '@/core/modules/types';
import { t } from '@/strings';
import { aiSchema } from './ai';
import { migrations } from './migrations';
import { onboarding } from './onboarding';
import { giftSchema, personSchema } from './schema';
import { settings } from './settings';

/** Living scenes, package 7: the picture's vars hook, loaded only when a picture shows (a `const`, so `check:modules`
 * does not count it as a widget file). */
const pictureVars = () => import('./picture');

const manifest: ModuleManifest = {
  id: 'people',
  get name() {
    return t.people.meta.name;
  },
  icon: 'users',
  identity: {
    hue: 'orchid',
    hue2: 'violet',
    widget: 'faellig',
    head: 'standard',
    tabs: true,
    signature: 'avatarRing',
  },
  version: 2,
  get description() {
    return t.people.meta.description;
  },
  routes: [
    {
      path: '/people',
      get label() {
        return t.people.meta.route;
      },
      nav: true,
      component: () => import('./routes/PeoplePage'),
    },
  ],
  dataSchema: {
    collections: {
      person: {
        schema: personSchema,
        indexes: ['name'],
        example: { name: 'Beispielperson', birthday: { month: 3, day: 15 } },
      },
      gift: {
        schema: giftSchema,
        indexes: ['personId', 'status', 'date'],
        example: { personId: 'Beispielperson', title: 'Beispielbuch', priceCents: 1990 },
      },
    },
  },
  migrations,
  widgets: [
    {
      id: 'next',
      get title() {
        return t.people.meta.widget;
      },
      defaultSize: 's',
      sizes: ALL_WIDGET_SIZES,
      component: () => import('./widgets/NextBirthdaysWidget'),
      // living scenes, package 7: lampions at the fence (modules/extras.md)
      picture: { step: 2, spot: 'party', vars: pictureVars },
    },
  ],
  aiSchema,
  settings,
  defaultEnabled: false,
  maturity: 'stable',
  seed: { version: 2, dependsOn: [] },
  layout: 'split',
  order: 100,
  area: 'plan',
  contributions: {
    onboarding,
    quickAdd: [
      {
        id: 'person',
        get label() {
          return t.people.meta.quickAdd;
        },
        to: '/people?new=1',
      },
    ],
    calendarItems: () => import('./calendar'),
    plannable: () => import('./plannable'),
    notifications: () => import('./notifications'),
    services: () => import('./services'),
  },
};

export default manifest;
