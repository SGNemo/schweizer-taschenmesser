import { useAppLock } from '@/core/applock/state';
import { bus } from '@/core/events';
import { carryOverSettings as carryOver } from '@/core/settings/carryOver';
import { dropIncoming, holdIncoming } from './incoming';

/** The retired `contracts` reminder lead (days before the deadline), unless that was already chosen here. */
export const carryOverSettings = (): Promise<void> =>
  carryOver({
    from: 'contracts',
    to: 'vault',
    fields: { remindDaysBeforeDeadline: ['remindDaysBefore', 'number'] },
  });

/**
 * Downloads' „Zu Unterlagen …“ (L1b, `document.requested`): the file is held in memory for the prefilled „Unterlage
 * eintragen“ dialog; nothing is stored before its button. A lock of the app drops it, and so does the module's stop;
 * a hand-over that arrives while the app is locked (a read that outlasted the lock) is not taken at all.
 */
export function listenForDocuments(): () => void {
  const offRequested = bus.on('document.requested', (req) => {
    if (useAppLock.getState().locked) return;
    req.reply(holdIncoming(req.title, req.file));
  });
  const offLocked = bus.on('app.locked', () => dropIncoming());
  return () => {
    offRequested();
    offLocked();
    dropIncoming();
  };
}

export default function start(): () => void {
  void carryOverSettings();
  return listenForDocuments();
}
