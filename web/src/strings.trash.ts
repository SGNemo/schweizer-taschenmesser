import { defineBundle } from '@/core/i18n/bundle';

/** "Zuletzt gelöscht" (Settings → Sync & Backup) in every UI language. */
export const tTrash = defineBundle(
  {
    title: 'Zuletzt gelöscht',
    description:
      'Gelöschtes (Unterlagen, Abos, Termine, ToDos, Notizen und mehr) bleibt eine Weile hier und lässt sich zurückholen.',
    keywords: ['Papierkorb', 'wiederherstellen', 'gelöscht', 'zurückholen'],
    keep: 'Gelöschtes aufbewahren',
    keepHint:
      'Aus: Zurückholen geht nur direkt nach dem Löschen („Rückgängig“), Dateien von Unterlagen werden nach kurzer Zeit entfernt. An: Gelöschtes bleibt auf diesem Gerät, auch im Backup.',
    days: 'Aufbewahren für',
    daysHint: 'Danach wird Gelöschtes endgültig entfernt',
    daysOptions: { '7': '7 Tage', '30': '30 Tage', '90': '90 Tage' },
    shortenTitle: 'Kürzer aufbewahren?',
    shortenBody: (n: number, days: number) =>
      n === 1
        ? `1 gelöschter Eintrag ist älter als ${days} Tage. Er lässt sich danach nicht mehr zurückholen.`
        : `${n} gelöschte Einträge sind älter als ${days} Tage. Sie lassen sich danach nicht mehr zurückholen.`,
    shortenConfirm: 'Kürzer aufbewahren',
    off: 'Aufbewahren ist aus. Gelöschtes lässt sich nur direkt über „Rückgängig“ zurückholen.',
    empty: (days: number) => `In den letzten ${days} Tagen wurde nichts gelöscht.`,
    kinds: {
      document: 'Unterlage',
      subscription: 'Abo',
      event: 'Termin',
      reminder: 'Erinnerung',
      todo: 'ToDo',
      note: 'Notiz',
      bookmark: 'Merkliste',
      list: 'Liste',
      pantry: 'Vorrat',
      person: 'Person',
      gift: 'Geschenk',
      invoice: 'Rechnung',
      budget: 'Budget',
      goal: 'Sparziel',
      account: 'Konto',
      booking: 'Buchung',
      habit: 'Gewohnheit',
      session: 'Zeiteintrag',
    },
    meta: (kind: string, date: string, days: number) =>
      `${kind} · gelöscht ${date} · noch ${days === 1 ? '1 Tag' : `${days} Tage`}`,
    restore: 'Wiederherstellen',
    restoreAria: (title: string) => `${title} wiederherstellen`,
    purge: 'Endgültig löschen',
    purgeAria: (title: string) => `${title} endgültig löschen`,
    purgeSure: 'Sicher? Endgültig löschen',
    restored: 'Wiederhergestellt.',
    purged: 'Endgültig gelöscht.',
    purgeWaits: 'Wird nach dem nächsten Abgleich endgültig entfernt.',
    list: (days: number) => `Gelöscht in den letzten ${days} Tagen`,
  },
  {
    en: {
      title: 'Recently deleted',
      description:
        'Deleted items (documents, subscriptions, events, to-dos, notes and more) stay here for a while and can be brought back.',
      keywords: ['trash', 'recycle bin', 'restore', 'deleted', 'undelete'],
      keep: 'Keep deleted items',
      keepHint:
        'Off: you can only bring something back right after deleting it (“Undo”); files of documents are removed after a short while. On: deleted items stay on this device, backups included.',
      days: 'Keep for',
      daysHint: 'After that, deleted items are removed for good',
      daysOptions: { '7': '7 days', '30': '30 days', '90': '90 days' },
      shortenTitle: 'Keep for a shorter time?',
      shortenBody: (n: number, days: number) =>
        n === 1
          ? `1 deleted item is older than ${days} days. It can no longer be brought back afterwards.`
          : `${n} deleted items are older than ${days} days. They can no longer be brought back afterwards.`,
      shortenConfirm: 'Keep for shorter',
      off: 'Keeping is off. Deleted items can only be brought back right away with “Undo”.',
      empty: (days: number) => `Nothing was deleted in the last ${days} days.`,
      kinds: {
        document: 'Document',
        subscription: 'Subscription',
        event: 'Event',
        reminder: 'Reminder',
        todo: 'To-do',
        note: 'Note',
        bookmark: 'Bookmark',
        list: 'List',
        pantry: 'Pantry item',
        person: 'Person',
        gift: 'Gift',
        invoice: 'Invoice',
        budget: 'Budget',
        goal: 'Savings goal',
        account: 'Account',
        booking: 'Transaction',
        habit: 'Habit',
        session: 'Time entry',
      },
      meta: (kind: string, date: string, days: number) =>
        `${kind} · deleted ${date} · ${days === 1 ? '1 day' : `${days} days`} left`,
      restore: 'Restore',
      restoreAria: (title: string) => `Restore ${title}`,
      purge: 'Delete for good',
      purgeAria: (title: string) => `Delete ${title} for good`,
      purgeSure: 'Sure? Delete for good',
      restored: 'Restored.',
      purged: 'Deleted for good.',
      purgeWaits: 'It will be removed for good after the next sync.',
      list: (days: number) => `Deleted in the last ${days} days`,
    },
  },
);
