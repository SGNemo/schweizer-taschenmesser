/// <reference lib="webworker" />
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import {
  asPayload,
  fallbackPayload,
  parsePushMessage,
  pushAad,
  pushPresentation,
  type PushPayload,
} from '@/core/notifications/pushPayload';
import { notificationTag } from '@/core/notifications/keys';
import { decryptValue, isEncrypted } from '@/core/sync/crypto';
import { cacheFirst, isLazyAsset } from '@/pwa/lazyCache';
import { SHARE_FILE_PATH, SHARE_PATH, createShareTarget } from '@/pwa/shareTarget';

declare const self: ServiceWorkerGlobalScope;

// App shell: precache all build assets and serve index.html for navigations (offline SPA).
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html')));
// "Teilen → Nemo" in the installed app (web manifest `share_target`, POST): text goes on to `/share`, a bank file is
// checked and held in memory for one `GET /share-file/<token>` by the finance page (src/pwa/shareTarget.ts).
const shareTarget = createShareTarget();
registerRoute(
  ({ url }) => url.origin === self.location.origin && url.pathname === SHARE_PATH,
  ({ request }) => shareTarget.post(request),
  'POST',
);
registerRoute(
  ({ url }) => url.origin === self.location.origin && url.pathname.startsWith(SHARE_FILE_PATH),
  async ({ url }) => shareTarget.take(url.pathname.slice(SHARE_FILE_PATH.length)),
);
// Build files outside the precache (tools, chat, password dictionaries, PDF.js fonts and decoders) load on
// first use and are kept here afterwards, so they work offline too (src/pwa/lazyCache.ts).
registerRoute(
  ({ url, request }) => isLazyAsset(url, request.method, self.location.origin),
  ({ request, event }) => cacheFirst(request, { waitUntil: (work) => event.waitUntil(work) }),
);

// The page asks us to activate a waiting worker after the user accepted the update prompt.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') void self.skipWaiting();
});

// Tapping a notification focuses the app (or opens it) at the given URL.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url: string = (event.notification.data as { url?: string } | undefined)?.url ?? '/';
  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const existing = clients[0];
      if (existing) {
        await existing.focus();
        if ('navigate' in existing) await existing.navigate(url);
      } else {
        await self.clients.openWindow(url);
      }
    })(),
  );
});

/**
 * The sync key for encrypted push payloads lives in the app's IndexedDB (`_secrets.syncConfig`).
 * Only the key is read; in the apps the server token is not in that record at all (S5, OS keystore).
 */
function readSyncKey(): Promise<CryptoKey | undefined> {
  return new Promise((resolve) => {
    const open = indexedDB.open('taschenmesser');
    open.onerror = () => resolve(undefined);
    open.onsuccess = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains('_secrets')) {
        db.close();
        return resolve(undefined);
      }
      const req = db.transaction('_secrets').objectStore('_secrets').get('syncConfig');
      req.onsuccess = () => {
        db.close();
        resolve((req.result as { value?: { key?: CryptoKey } } | undefined)?.value?.key);
      };
      req.onerror = () => {
        db.close();
        resolve(undefined);
      };
    };
  });
}

async function payloadOf(text: string): Promise<{ key?: string; payload: PushPayload }> {
  const message = parsePushMessage(text);
  if (!message) return { payload: fallbackPayload(self.navigator.languages) };
  try {
    if (!isEncrypted(message.payload)) {
      return {
        key: message.key,
        payload:
          asPayload(JSON.parse(message.payload)) ?? fallbackPayload(self.navigator.languages),
      };
    }
    const key = await readSyncKey();
    if (!key) return { key: message.key, payload: fallbackPayload(self.navigator.languages) };
    const plain = await decryptValue(key, pushAad(message.key), message.payload);
    return {
      key: message.key,
      payload: asPayload(plain) ?? fallbackPayload(self.navigator.languages),
    };
  } catch {
    return { key: message.key, payload: fallbackPayload(self.navigator.languages) };
  }
}

// Web Push (optional, via the user's sync server): show the notification even when the app is closed.
self.addEventListener('push', (event) => {
  event.waitUntil(
    (async () => {
      // An open, visible app shows the reminder itself (core/notifications/scheduler.ts).
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      // `userAgentData` exists only in Chromium-based browsers.
      const how = pushPresentation(windows, 'userAgentData' in self.navigator);
      if (how === 'skip') return;
      const { key, payload } = await payloadOf(event.data?.text() ?? '');
      const tag = key === undefined ? undefined : notificationTag(key);
      // `quiet`: the push must show something, but the open app already has the card. A popup the app
      // showed itself (same tag) stays; otherwise the push's own is closed again at once.
      const shownByApp =
        how === 'quiet' && tag !== undefined
          ? (await self.registration.getNotifications({ tag })).length > 0
          : false;
      await self.registration.showNotification(payload.title, {
        body: payload.body,
        // Same tag rule as the local scheduler: a notification shown by both appears only once.
        tag,
        icon: '/pwa-192.png',
        badge: '/pwa-badge-96.png',
        data: { url: payload.url ?? '/' },
        // "Stumm" (core/notifications/mute.ts): shown, but without sound or vibration.
        ...(payload.quiet || how === 'quiet' ? { silent: true } : {}),
      });
      if (how === 'quiet' && !shownByApp)
        for (const n of await self.registration.getNotifications(tag ? { tag } : undefined))
          if (n.title === payload.title) n.close();
    })(),
  );
});
