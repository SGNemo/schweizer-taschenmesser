import { z } from 'zod';
import type { ModuleSettings } from '@/core/modules/types';
import { t } from '@/strings';

/**
 * 24 h or 12 h follows the format region (Settings → Sprache & Format); seconds are never shown, so neither is a
 * setting here. Two switches: the IANA zone under each place, and the weather at the places (network, off by default).
 */
const schema = z.object({
  showZone: z.boolean(),
  /** "Wetter bei Orten zeigen" (package 4): the only network use of the clock, off by default. Optional: stored prefs stay valid. */
  weather: z.boolean().optional(),
});

export type ClockPrefs = z.output<typeof schema>;

export const settings: ModuleSettings = {
  schema,
  defaults: { showZone: true, weather: false } satisfies ClockPrefs,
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
