import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { carryOverSettings } from './carryOver';
import { setSettings, settingsRepo } from './settings';

beforeEach(async () => {
  await db.table('_settings').clear();
});

const reminders = {
  from: 'old',
  to: 'new',
  fields: { time: ['defaultTime', 'string'], days: ['lead', 'number'] },
} as const;

describe('carryOverSettings', () => {
  it('copies values of the right type, key by key, unless chosen in the new module', async () => {
    await setSettings('module.old', { defaultTime: '08:00', lead: 'three' });
    await setSettings('module.new', { other: true });
    await carryOverSettings(reminders);
    expect(await settingsRepo.get('module.new')).toMatchObject({ other: true, time: '08:00' });
    expect(await settingsRepo.get('module.new')).not.toHaveProperty('days');

    await setSettings('module.new', { time: '07:00' });
    await carryOverSettings(reminders);
    expect((await settingsRepo.get('module.new'))?.time).toBe('07:00');
  });

  it('with onlyIntoEmpty leaves a new module alone that has settings', async () => {
    await setSettings('module.old', { defaultTime: '08:00' });
    await setSettings('module.new', {});
    await carryOverSettings({ ...reminders, onlyIntoEmpty: true });
    expect(await settingsRepo.get('module.new')).not.toHaveProperty('time');
  });

  it('writes nothing when the old module had nothing', async () => {
    await carryOverSettings(reminders);
    expect(await settingsRepo.get('module.new')).toBeUndefined();
  });
});
