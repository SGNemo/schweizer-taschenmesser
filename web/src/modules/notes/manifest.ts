import { ALL_WIDGET_SIZES, type ModuleManifest } from '@/core/modules/types';
import { migrations } from './migrations';
import { onboarding } from './onboarding';
import { noteSchema, notebookSchema } from './schema';
import { settings } from './settings';
import { t } from '@/strings';

const manifest: ModuleManifest = {
  id: 'notes',
  get name() {
    return t.notes.meta.name;
  },
  icon: 'note',
  identity: {
    hue: 'violet',
    hue2: 'indigo',
    widget: 'notiz',
    head: 'standard',
    signature: 'notePaper',
    type: 'serif',
  },
  version: 3,
  get description() {
    return t.notes.meta.description;
  },
  routes: [
    {
      path: '/notes',
      get label() {
        return t.notes.meta.route;
      },
      nav: true,
      component: () => import('./routes/NotesPage'),
    },
  ],
  dataSchema: {
    collections: {
      note: {
        schema: noteSchema,
        indexes: ['pinned'],
        example: { title: 'Geschenkideen', body: 'Buch, Kerze, Tee' },
      },
      notebook: {
        schema: notebookSchema,
        indexes: [],
        example: { name: 'Garten und Haus', tone: 2, icon: 'home' },
      },
    },
  },
  migrations,
  widgets: [
    {
      id: 'recent',
      get title() {
        return t.notes.meta.widget;
      },
      defaultSize: 's',
      sizes: ALL_WIDGET_SIZES,
      component: () => import('./widgets/RecentNotesWidget'),
    },
  ],
  aiSchema: () => import('./ai').then((m) => m.aiSchema),
  settings,
  defaultEnabled: false,
  maturity: 'stable',
  seed: { version: 5, dependsOn: [] },
  layout: 'split',
  order: 80,
  area: 'knowledge',
  contributions: {
    onboarding,
    // What a link to one of these says about its target (alive, gone); read through `resolveLink` only.
    linkTarget: () => import('./linkTarget'),
    services: () => import('./services'),
    quickAdd: [
      {
        id: 'note',
        get label() {
          return t.notes.meta.quickAdd;
        },
        to: '/notes?new=1',
      },
    ],
  },
};

export default manifest;
