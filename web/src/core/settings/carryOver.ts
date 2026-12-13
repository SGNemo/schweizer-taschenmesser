import { settingsRepo, setSettings } from './settings';

/** One copied setting: its key in the retired module and the type it must have there. */
export type CarriedField = readonly [oldKey: string, type: 'string' | 'number' | 'boolean'];

export interface CarryOver {
  /** The retired module („reminders“). */
  from: string;
  /** The module that took it over („calendar“). */
  to: string;
  /** New key → old key and type; a value of another type is left behind. */
  fields: Record<string, CarriedField>;
  /** Only while the new module has no settings at all (default: per key, unless that key was chosen already). */
  onlyIntoEmpty?: boolean;
}

/**
 * One-time carry-over of settings from a module that was merged into another (reminders → calendar, birthdays →
 * people, contracts → vault). Runs on every start and does nothing once the new module has the value: no flag is
 * stored, a choice made in the new module always wins.
 */
export async function carryOverSettings({
  from,
  to,
  fields,
  onlyIntoEmpty = false,
}: CarryOver): Promise<void> {
  const here = await settingsRepo.get(`module.${to}`);
  if (onlyIntoEmpty && here) return;
  const patch: Record<string, unknown> = {};
  let old: Record<string, unknown> | undefined;
  for (const [key, [oldKey, type]] of Object.entries(fields)) {
    if (here && key in here) continue;
    old ??= (await settingsRepo.get(`module.${from}`)) ?? {};
    if (typeof old[oldKey] === type) patch[key] = old[oldKey];
  }
  if (Object.keys(patch).length > 0) await setSettings(`module.${to}`, patch);
}
