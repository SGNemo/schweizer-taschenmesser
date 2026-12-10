import { useAppLock } from '@/core/applock/state';
import { bus } from '@/core/events';
import { settingsRepo, setSettings } from '@/core/settings/settings';
import { dropIncoming, holdIncoming } from './incoming';

/**
 * One-time carry-over of the retired `contracts` reminder lead (days before the cancellation
 * deadline) into `remindDaysBeforeDeadline`, unless that setting was already chosen here.
 */
export async function carryOverSettings(): Promise<void> {
  const here = await settingsRepo.get('module.vault');
  if (here && 'remindDaysBeforeDeadline' in here) return;
  const old = await settingsRepo.get('module.contracts');
  if (typeof old?.remindDaysBefore === 'number')
    await setSettings('module.vault', { remindDaysBeforeDeadline: old.remindDaysBefore });
}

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
