import { noOnboarding } from '@/core/importer/types';
import { ALL_WIDGET_SIZES, type ModuleManifest } from '@/core/modules/types';
import { t } from '@/strings';
import { tAi } from '@/strings.ai';
import { chatShortcuts } from './keys';
import { migrations } from './migrations';
import { messageSchema, profileSchema, threadSchema } from './schema';
import { settings } from './settings';

/**
 * Chat with the built-in model or the configured providers. **No `aiSchema`, no `searchable`, no
 * data API:** the content of chats never reaches the assistant's query layer, the local API or the
 * search. What a chat may read from other modules is chosen per chat and shown before sending
 * (`context.ts`); the password vault is never part of it.
 */
const manifest: ModuleManifest = {
  id: 'chat',
  get name() {
    return t.chat.meta.name;
  },
  icon: 'sparkles',
  identity: {
    hue: 'sky',
    hue2: 'cobalt',
    widget: 'notiz',
    head: 'standard',
    signature: 'bubble',
  },
  version: 7,
  dataApi: false,
  get description() {
    return t.chat.meta.description;
  },
  routes: [
    {
      path: '/chat',
      get label() {
        return t.chat.meta.route;
      },
      nav: true,
      component: () => import('./routes/ChatPage'),
    },
    {
      // The models page from the chat (`?thread=<id>`: „use“ applies to that chat).
      path: '/chat/models',
      get label() {
        return tAi.models.title;
      },
      component: () => import('./routes/ChatModels'),
    },
    {
      // Personal profiles of the built-in model (`?profile=<id|new>`): create, edit, try (PC app only).
      path: '/chat/playground',
      get label() {
        return t.chat.meta.profiles;
      },
      component: () => import('./routes/ChatPlayground'),
    },
  ],
  dataSchema: {
    collections: {
      thread: { schema: threadSchema, indexes: ['pinned', 'archived'] },
      message: { schema: messageSchema, indexes: ['threadId'] },
      // Personal profiles of the built-in model: this device only (no sync, no backup).
      profile: { schema: profileSchema, indexes: ['createdAt'], local: true },
    },
  },
  migrations,
  widgets: [
    {
      id: 'recent',
      get title() {
        return t.chat.meta.widget;
      },
      defaultSize: 's',
      sizes: ALL_WIDGET_SIZES,
      component: () => import('./widgets/RecentChatsWidget'),
    },
  ],
  settings,
  defaultEnabled: false,
  maturity: 'preview',
  seed: { version: 2, dependsOn: [] },
  layout: 'reading',
  area: 'knowledge',
  order: 90,
  contributions: {
    onboarding: noOnboarding,
    // At start: provider/model pairs that can only fail are repaired (providerChoice.ts).
    services: () => import('./services'),
    // Its keys in the `?` sheet: texts only, the handlers stay on the pages.
    shortcuts: chatShortcuts,
    quickAdd: [
      {
        id: 'chat',
        get label() {
          return t.chat.meta.quickAdd;
        },
        to: '/chat?new=1',
      },
    ],
  },
};

export default manifest;
