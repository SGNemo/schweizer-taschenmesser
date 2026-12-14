// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LOCAL_MODELS } from '@/core/ai/local/catalogue';
import { writeLocalPrefs } from '@/core/ai/local/prefs';
import { useLocalModel } from '@/core/ai/local/state';
import { db } from '@/core/db/db';
import { setPlatform } from '@/core/platform';
import { createFakeLocalModel } from '@/core/platform/fakeLocalModel';
import { createWebPlatform } from '@/core/platform/web';
import { tryProfile } from '../engine';
import { PRESET_SAMPLING } from '../profile';
import type { Profile } from '../schema';

const [device, base] = LOCAL_MODELS;

const profile = (patch: Partial<Profile> = {}): Profile => ({
  name: 'Knapp',
  baseModel: base!.id,
  instructions: 'PROFIL-ANWEISUNG',
  examples: [{ question: 'BEISPIEL-FRAGE', answer: 'BEISPIEL-ANTWORT' }],
  preset: 'balanced',
  contextModules: [],
  ...patch,
});

async function useFake(installed = [device!, base!]) {
  const fake = createFakeLocalModel({
    models: installed.map((m) => ({ file: m.file, bytes: m.bytes })),
    answer: () => 'Kurz.',
  });
  setPlatform({ ...createWebPlatform(), localModel: fake });
  writeLocalPrefs({ file: device!.file, first: true, autoLoad: true });
  await useLocalModel.getState().refresh();
  return fake;
}

beforeEach(async () => {
  for (const name of ['chat_thread', 'chat_message', 'chat_profile', '_aiUsage', '_outbox'])
    await db.table(name).clear();
  localStorage.clear();
});
afterEach(() => setPlatform(undefined));

describe('tryProfile', () => {
  it('profile side: sampling, instructions and examples go out; tokens come back', async () => {
    const fake = await useFake();
    const tokens: string[] = [];
    const r = await tryProfile(profile(), 'ECHTE-FRAGE', 'profile', {
      onToken: (t) => tokens.push(t),
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.text).toBe('Kurz.');
    const req = fake.requests[0]!;
    expect(req.sampling).toEqual(PRESET_SAMPLING.balanced);
    expect(req.prompt).toContain('PROFIL-ANWEISUNG');
    expect(req.prompt).toContain('BEISPIEL-ANTWORT');
    expect(req.prompt).toContain('ECHTE-FRAGE');
  });

  it('base side: no sampling, no instructions, no examples', async () => {
    const fake = await useFake();
    const r = await tryProfile(profile(), 'ECHTE-FRAGE', 'base', {});
    expect(r.ok).toBe(true);
    const req = fake.requests[0]!;
    expect('sampling' in req).toBe(false);
    expect(req.prompt).toContain('ECHTE-FRAGE');
    expect(req.prompt).not.toContain('PROFIL-ANWEISUNG');
    expect(req.prompt).not.toContain('BEISPIEL-ANTWORT');
  });

  it('„Genau“ sends no sampling key', async () => {
    const fake = await useFake();
    await tryProfile(profile({ preset: 'exact' }), 'F', 'profile', {});
    expect('sampling' in fake.requests[0]!).toBe(false);
  });

  it('a base model that is not installed is named, nothing is sent', async () => {
    const fake = await useFake([device!]);
    for (const side of ['profile', 'base'] as const) {
      const r = await tryProfile(profile(), 'F', side, {});
      expect(r).toMatchObject({ ok: false, error: 'profile-model-missing' });
    }
    expect(fake.requests).toHaveLength(0);
  });

  it('an own number out of range is refused before sending', async () => {
    const fake = await useFake();
    const r = await tryProfile(profile({ sampling: { temperature: 3 } }), 'F', 'profile', {});
    expect(r).toMatchObject({ ok: false, error: 'profile-params', detail: 'temperature' });
    expect(fake.requests).toHaveLength(0);
  });

  it('stores no chat and no message', async () => {
    await useFake();
    await tryProfile(profile(), 'F', 'profile', {});
    await tryProfile(profile(), 'F', 'base', {});
    expect(await db.table('chat_thread').count()).toBe(0);
    expect(await db.table('chat_message').count()).toBe(0);
  });
});
