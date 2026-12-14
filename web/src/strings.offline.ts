import { defineBundle } from '@/core/i18n/bundle';

/**
 * Parts that load on first use (tools, chat, the password strength check) and were never opened online,
 * in every UI language. Calm: no error wording, the way forward is "online once" (core/net/OnlineChunk).
 *
 * `page` / `pageBack` (German and English only, docs/i18n/FROZEN.md): a module page whose code did not arrive
 * (layout/PageLoadingCard, `failed`). Nothing is loading any more there, so the card promises a reload, not that
 * "it continues".
 */
export const tOffline = defineBundle(
  {
    part: 'Dieser Teil lädt beim ersten Öffnen aus dem Netz. Sobald du wieder online bist, geht es hier weiter.',
    strength:
      'Die Stärke-Anzeige lädt beim ersten Mal aus dem Netz. Sobald du online bist, erscheint sie hier.',
    page: 'Diese Seite braucht einmal das Netz. Sobald du wieder online bist, kannst du sie hier neu laden.',
    pageBack: 'Du bist wieder online. Mit „Neu laden“ ist die Seite gleich da.',
  },
  {
    en: {
      part: 'This part loads from the internet the first time you open it. As soon as you are back online, it continues here.',
      strength:
        'The strength check loads from the internet the first time. As soon as you are online, it shows up here.',
      page: 'This page needs the internet once. As soon as you are back online, you can reload it here.',
      pageBack: 'You are back online. “Reload” brings the page up right away.',
    },
  },
);
