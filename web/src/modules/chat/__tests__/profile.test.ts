// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LOCAL_MODELS } from '@/core/ai/local/catalogue';
import { MAX_PROMPT_CHARS } from '@/core/ai/local/prompts/chat';
import { writeLocalPrefs } from '@/core/ai/local/prefs';
import { useLocalModel } from '@/core/ai/local/state';
import { db } from '@/core/db/db';
import { syncedTableNames } from '@/core/db/schema';
import { allManifests } from '@/core/modules/registry';
import { setPlatform } from '@/core/platform';
import { createFakeLocalModel } from '@/core/platform/fakeLocalModel';
import { samplingError } from '@/core/platform/localModel';
import { createWebPlatform } from '@/core/platform/web';
import { setNow } from '@/core/time/now';
import { addQuestion, generateReply } from '../engine';
import {
  addExample,
  blankProfile,
  draftOf,
  fitProfile,
  gateOf,
  incompleteExamples,
  lastProfileId,
  newProfileChat,
  ownParamsError,
  parseParam,
  profileOfDraft,
  profileGate,
  profileParamsError,
  samplingOf,
  PRESET_SAMPLING,
} from '../profile';
import { profileRepo, threadRepo } from '../repo';
import {
  PROFILE_BUDGET,
  PROFILE_MAX_EXAMPLES,
  PROFILE_PRESETS,
  profileSchema,
  type Profile,
  type Thread,
} from '../schema';

const [device, base] = LOCAL_MODELS;

const profileData = (patch: Partial<Profile> = {}): Profile => ({
  name: 'Knapp',
  baseModel: base!.id,
  instructions: 'Antworte in einem Satz.',
  examples: [],
  preset: 'exact',
  contextModules: [],
  ...patch,
});

const thread: Thread = {
  title: 'Neuer Chat',
  autoTitle: true,
  pinned: false,
  archived: false,
  engine: 'local',
  contextModules: [],
  tokensIn: 0,
  tokensOut: 0,
  costUsd: 0,
};

beforeEach(async () => {
  for (const name of ['chat_thread', 'chat_message', 'chat_profile', '_aiUsage', '_outbox']) {
    await db.table(name).clear();
  }
  localStorage.clear();
});
afterEach(() => {
  setPlatform(undefined);
  setNow();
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

describe('profile parameters', () => {
  it('„Genau“ sends no sampling at all, also with own numbers stored', () => {
    expect(samplingOf(profileData())).toBeUndefined();
    expect(samplingOf(profileData({ sampling: { temperature: 1.5, seed: 7 } }))).toBeUndefined();
  });

  it('every preset is inside the ranges of the runtime', () => {
    for (const preset of PROFILE_PRESETS)
      expect(samplingError(PRESET_SAMPLING[preset])).toBeUndefined();
  });

  it('own numbers go on top of the preset and are refused, never clamped, out of range', () => {
    expect(samplingOf(profileData({ preset: 'free', sampling: { seed: 42 } }))).toEqual({
      temperature: 1,
      topP: 0.95,
      repeatPenalty: 1.1,
      seed: 42,
    });
    expect(profileParamsError(profileData({ preset: 'balanced', sampling: { topP: 0 } }))).toBe(
      'topP',
    );
    expect(
      profileParamsError(profileData({ preset: 'exact', sampling: { topP: 0 } })),
    ).toBeUndefined();
  });
});

describe('profile budget', () => {
  it('sends instructions whole, fills examples in order and stops at the first that does not fit', () => {
    const instructions = 'x'.repeat(1000);
    const fits = { question: 'q'.repeat(400), answer: 'a'.repeat(400) };
    const tooBig = { question: 'q'.repeat(500), answer: 'a'.repeat(500) };
    const small = { question: 'kurz', answer: 'ja' };
    const fit = fitProfile({ instructions, examples: [fits, tooBig, small] });
    expect(fit.sent).toBe(1);
    expect(fit.prefix).toEqual([
      { role: 'user', content: fits.question },
      { role: 'assistant', content: fits.answer },
    ]);
    expect(fit.used).toBe(1800);
    expect(fit.historyChars).toBe(MAX_PROMPT_CHARS - 1800);
    expect(fitProfile({ instructions: 'x'.repeat(PROFILE_BUDGET), examples: [small] }).sent).toBe(
      0,
    );
  });
});

describe('profile data', () => {
  it('stays on this device: not synced, not in the backup, nothing queued', async () => {
    expect(syncedTableNames(allManifests)).not.toContain('chat_profile');
    await profileRepo.create(profileData());
    const queued = await db.table('_outbox').toArray();
    expect(queued.filter((r: { collection?: string }) => r.collection === 'chat_profile')).toEqual(
      [],
    );
  });

  it('never holds the vault as module data', () => {
    expect(profileSchema.safeParse(profileData({ contextModules: ['accounts'] })).success).toBe(
      false,
    );
    expect(profileSchema.safeParse(profileData({ contextModules: ['todos'] })).success).toBe(true);
  });

  it('a gate per chat: none without a profile, ready, missing, no runtime', async () => {
    await useFake();
    const p = await profileRepo.create(profileData());
    expect(await profileGate({})).toEqual({ kind: 'none' });
    expect((await profileGate({ profileId: p.id })).kind).toBe('ready');
    expect(await profileGate({ profileId: 'other-pc' })).toEqual({ kind: 'missing' });
    setPlatform(createWebPlatform());
    expect(await profileGate({ profileId: p.id })).toEqual({ kind: 'no-runtime' });
  });

  it('the screen gate: loading until known, an unreadable status counts as no runtime', () => {
    const status = { models: [], devices: [] };
    expect(gateOf('p', true, undefined, undefined)).toEqual({ kind: 'loading' });
    expect(gateOf('p', true, undefined, undefined, 'ipc')).toEqual({ kind: 'no-runtime' });
    expect(gateOf('p', false, status, null)).toEqual({ kind: 'no-runtime' });
    expect(gateOf('p', true, status, null)).toEqual({ kind: 'missing' });
    expect(gateOf(undefined, true, status, null)).toEqual({ kind: 'none' });
  });
});

describe('profile in the engine', () => {
  it('uses its base model, its instructions instead of the chat’s own, examples before the history', async () => {
    const fake = await useFake();
    const p = await profileRepo.create(
      profileData({
        instructions: 'PROFIL-ANWEISUNG',
        examples: [{ question: 'BEISPIEL-FRAGE', answer: 'BEISPIEL-ANTWORT' }],
      }),
    );
    const t = await threadRepo.create({
      ...thread,
      systemPrompt: 'EIGENE-ANWEISUNG',
      profileId: p.id,
    });
    await addQuestion(t.id, 'ECHTE-FRAGE');
    const result = await generateReply(t.id, {});
    expect(result.ok && result.message.model).toBe(base!.label);
    expect((await fake.status()).loaded?.file).toBe(base!.file);
    const req = fake.requests[0]!;
    expect(req.prompt).toContain('PROFIL-ANWEISUNG');
    expect(req.prompt).not.toContain('EIGENE-ANWEISUNG');
    expect(req.prompt.indexOf('BEISPIEL-ANTWORT')).toBeLessThan(req.prompt.indexOf('ECHTE-FRAGE'));
    // „Genau“: no sampling key at all, exactly today's request.
    expect('sampling' in req).toBe(false);
  });

  it('a long history never pushes the examples out', async () => {
    const fake = await useFake();
    const p = await profileRepo.create(
      profileData({ examples: [{ question: 'BEISPIEL-FRAGE', answer: 'BEISPIEL-ANTWORT' }] }),
    );
    // A running clock: questions and answers in the same millisecond would not sort as pairs (see `byTime`).
    let at = 1_000;
    setNow(() => (at += 10));
    const t = await threadRepo.create({ ...thread, profileId: p.id });
    for (let i = 0; i < 6; i++) {
      await addQuestion(t.id, `FRAGE-${i} ${'w'.repeat(1500)}`);
      await generateReply(t.id, {});
    }
    const prompt = fake.requests.at(-1)!.prompt;
    expect(prompt).toContain('BEISPIEL-ANTWORT');
    expect(prompt).toContain('FRAGE-5');
    expect(prompt).not.toContain('FRAGE-0');
  });
});

describe('playground helpers', () => {
  it('parseParam: empty is the preset, a comma is a decimal point, text stays NaN', () => {
    expect(parseParam('')).toBeUndefined();
    expect(parseParam('  ')).toBeUndefined();
    expect(parseParam('0,7')).toBe(0.7);
    expect(parseParam('42')).toBe(42);
    expect(parseParam('abc')).toBeNaN();
  });

  it('ownParamsError names the first field out of range, nothing for empty', () => {
    expect(ownParamsError({ temperature: 3 })).toBe('temperature');
    expect(ownParamsError({ seed: 1.5 })).toBe('seed');
    expect(ownParamsError(undefined)).toBeUndefined();
    expect(ownParamsError({})).toBeUndefined();
  });

  it('blankProfile is „Genau“ with the given base model', () => {
    expect(blankProfile(base!.id)).toMatchObject({
      name: '',
      baseModel: base!.id,
      preset: 'exact',
      examples: [],
    });
  });

  it('draft round trip keeps values and drops empty pairs; half filled ones are reported', () => {
    const draft = draftOf(
      profileData({
        preset: 'free',
        sampling: { temperature: 0.5, seed: 3 },
        examples: [{ question: 'Q1', answer: 'A1' }],
      }),
    );
    expect(draft.params).toEqual({ temperature: '0.5', topP: '', repeatPenalty: '', seed: '3' });
    expect(profileOfDraft(draft)).toEqual(
      profileData({
        preset: 'free',
        sampling: { temperature: 0.5, seed: 3 },
        examples: [{ question: 'Q1', answer: 'A1' }],
      }),
    );
    draft.examples = [
      { question: ' Q1 ', answer: ' A1 ' },
      { question: '', answer: '' },
      { question: 'nur Frage', answer: ' ' },
      { question: '', answer: 'nur Antwort' },
    ];
    expect(incompleteExamples(draft)).toEqual([3, 4]);
    expect(profileOfDraft(draft).examples).toEqual([{ question: 'Q1', answer: 'A1' }]);
  });

  it('profileOfDraft never keeps the vault in the module data', () => {
    const draft = draftOf(profileData());
    draft.contextModules = ['todos', 'accounts'];
    expect(profileOfDraft(draft).contextModules).toEqual(['todos']);
  });

  it('addExample appends the trimmed pair, remembers the profile, undo removes it', async () => {
    const p = await profileRepo.create(profileData({ examples: [{ question: 'a', answer: 'b' }] }));
    expect(lastProfileId()).toBeUndefined();
    const r = await addExample(p.id, { question: '  Frage ', answer: ' Antwort\n' });
    expect(r.ok).toBe(true);
    expect((await profileRepo.get(p.id))!.examples).toEqual([
      { question: 'a', answer: 'b' },
      { question: 'Frage', answer: 'Antwort' },
    ]);
    expect(lastProfileId()).toBe(p.id);
    if (r.ok) await r.undo();
    expect((await profileRepo.get(p.id))!.examples).toEqual([{ question: 'a', answer: 'b' }]);
  });

  it('undo does nothing when the profile changed since', async () => {
    const p = await profileRepo.create(profileData());
    const r = await addExample(p.id, { question: 'Q', answer: 'A' });
    await profileRepo.update(p.id, {
      examples: [
        { question: 'Q', answer: 'A' },
        { question: 'X', answer: 'Y' },
      ],
    });
    if (r.ok) await r.undo();
    expect((await profileRepo.get(p.id))!.examples).toHaveLength(2);
  });

  it('addExample refuses at the limit and for an unknown profile', async () => {
    const full = Array.from({ length: PROFILE_MAX_EXAMPLES }, (_, i) => ({
      question: `q${i}`,
      answer: `a${i}`,
    }));
    const p = await profileRepo.create(profileData({ examples: full }));
    expect(await addExample(p.id, { question: 'Q', answer: 'A' })).toEqual({
      ok: false,
      reason: 'full',
    });
    expect(await addExample('nope', { question: 'Q', answer: 'A' })).toEqual({
      ok: false,
      reason: 'missing',
    });
    expect((await profileRepo.get(p.id))!.examples).toHaveLength(PROFILE_MAX_EXAMPLES);
  });

  it('newProfileChat starts a locked local chat on the base model, without the vault', async () => {
    const p = await profileRepo.create(profileData());
    // A row from another device may hold the vault: the chat never gets it.
    const t = await newProfileChat({ ...p, contextModules: ['todos', 'accounts'] }, 'Neuer Chat');
    expect(t).toMatchObject({
      engine: 'local',
      profileId: p.id,
      localModel: p.baseModel,
      contextModules: ['todos'],
      title: 'Neuer Chat',
    });
    expect(await threadRepo.get(t.id)).toBeTruthy();
  });
});
