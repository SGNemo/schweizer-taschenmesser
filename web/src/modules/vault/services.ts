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
 * Downloads' „Zu Unterlagen …“ (L1b, `document.requested`): the file is held in memory for the prefilled „Neuer
 * Eintrag“ dialog; nothing is stored before „Speichern“. A lock of the app drops it, and so does the module's stop.
 */
export function listenForDocuments(): () => void {
  const offRequested = bus.on('document.requested', (req) =>
    req.reply(holdIncoming(req.title, req.file)),
  );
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
