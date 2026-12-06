import { bus } from '@/core/events';
import { settingsRepo, setSettings } from '@/core/settings/settings';
import { moveEventDay } from './moveRequest';

/**
 * One-time carry-over of the retired `reminders` module's default time into
 * `defaultReminderTime`, unless that was already chosen here.
 */
export async function carryOverSettings(): Promise<void> {
  const here = await settingsRepo.get('module.calendar');
  if (here && 'defaultReminderTime' in here) return;
  const old = await settingsRepo.get('module.reminders');
  if (typeof old?.defaultTime === 'string')
    await setSettings('module.calendar', { defaultReminderTime: old.defaultTime });
}

export default function start(): () => void {
  void carryOverSettings();
  // The planner's „Verschieben …“ of an appointment (QA 7 P28): only own single events, read and written here.
  return bus.on('calendar.moveRequested', async ({ eventId, from, to }) => {
    await moveEventDay(eventId, from, to);
  });
}
