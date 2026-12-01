import { z } from 'zod';
import { dateTimeFormat } from '@/core/i18n/format';
import type { ModuleSettings, SettingField } from '@/core/modules/types';
import { t } from '@/strings';
import { workOf, type WorkHours } from './planner';

/**
 * 24 h or 12 h follows the format region (Settings → Sprache & Format); seconds are never shown, so neither is a
 * setting here. The IANA zone under each place, the own working hours the meeting planner checks (the places carry
 * theirs on the place), and the weather at the places (network, off by default).
 */
const hour = z.string().regex(/^(?:[0-9]|1[0-9]|2[0-4])$/);

const schema = z.object({
  showZone: z.boolean(),
  workFrom: hour,
  workTo: hour,
  /** "Wetter bei Orten zeigen" (package 4): the only network use of the clock, off by default. Optional: stored prefs stay valid. */
  weather: z.boolean().optional(),
});

export type ClockPrefs = z.output<typeof schema>;

/** "09:00" / "9 AM" for a full hour; 24 is the end of the day. */
export function hourLabel(h: number): string {
  if (h >= 24) return t.clock.plan.endOfDay;
  return dateTimeFormat({ hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }).format(
    Date.UTC(2026, 0, 1, h),
  );
}

/** Select options for full hours `from`..`to` (labels read at render time). */
export const hourOptions = (from: number, to: number): { value: string; label: string }[] =>
  Array.from({ length: to - from + 1 }, (_, i) => {
    const h = from + i;
    return {
      value: String(h),
      get label() {
        return hourLabel(h);
      },
    };
  });

const workField = (key: 'workFrom' | 'workTo'): SettingField => ({
  key,
  get label() {
    return t.clock.meta[key];
  },
  get help() {
    return t.clock.meta.workHelp;
  },
  type: 'select',
  options: key === 'workFrom' ? hourOptions(0, 23) : hourOptions(1, 24),
});

export const settings: ModuleSettings = {
  schema,
  defaults: { showZone: true, workFrom: '9', workTo: '17', weather: false } satisfies ClockPrefs,
  fields: [
    {
      key: 'showZone',
      get label() {
        return t.clock.meta.showZone;
      },
      get help() {
        return t.clock.meta.showZoneHelp;
      },
      type: 'boolean',
    },
    workField('workFrom'),
    workField('workTo'),
    {
      key: 'weather',
      get label() {
        return t.clock.meta.weather;
      },
      get help() {
        return t.clock.meta.weatherHelp;
      },
      type: 'boolean',
    },
  ],
};

/** The own working hours from the settings; a broken or equal pair falls back to 9–17. */
export const ownWork = (prefs: Partial<ClockPrefs> | undefined): WorkHours =>
  workOf(Number(prefs?.workFrom ?? 9), Number(prefs?.workTo ?? 17));
