// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setPlatform } from '@/core/platform';
import { createFakeLocalModel, type FakeLocalModel } from '@/core/platform/fakeLocalModel';
import { createWebPlatform } from '@/core/platform/web';
import { findModel, findModelByFile, LOCAL_MODELS } from './catalogue';
import {
  chatModelOf,
  defaultOwnLabel,
  isOwnFile,
  ownModels,
  suggestTemplate,
  writeOwnMeta,
} from './own';
import { getLocalPrefs, readLocalPrefs, writeLocalPrefs } from './prefs';
import { localModelActive, localStageReady, useLocalModel } from './state';

const OWN = 'own-Mein-Modell.gguf';
const GIB = 1024 ** 3;

let fake: FakeLocalModel;
async function install(options: Parameters<typeof createFakeLocalModel>[0] = {}) {
  fake = createFakeLocalModel(options);
  setPlatform({ ...createWebPlatform(), kind: 'desktop', localModel: fake });
  await useLocalModel.getState().refresh();
}

beforeEach(() => {
  localStorage.clear();
  writeLocalPrefs({ file: '', first: true, autoLoad: true, gpu: true, own: undefined });
  useLocalModel.setState({
    status: undefined,
    busy: undefined,
    progress: undefined,
    error: undefined,
  });
});
afterEach(() => setPlatform(undefined));

describe('own model files are never catalogue models', () => {
  it('no catalogue id or file looks like an own file', () => {
    for (const m of LOCAL_MODELS) {
      expect(isOwnFile(m.file)).toBe(false);
      expect(isOwnFile(m.id)).toBe(false);
    }
    expect(findModelByFile(OWN)).toBeUndefined();
    expect(findModel(OWN)).toBeUndefined();
  });

  it('an own file is never ready for the entry stage, even when chosen as the device file', async () => {
    await install({ models: [{ file: OWN, bytes: 2 * GIB }] });
    writeOwnMeta(OWN, { template: 'chatml' });
    writeLocalPrefs({ file: OWN });
    expect(localStageReady()).toBe(false);
    // the cloud fallback rule only counts catalogue models too
    expect(localModelActive()).toBe(false);
    expect(findModelByFile(getLocalPrefs().file)).toBeUndefined();
  });
});

describe('ownModels and chatModelOf', () => {
  const status = {
    models: [
      { file: OWN, bytes: 2 * GIB },
      { file: LOCAL_MODELS[0]!.file, bytes: 1 },
    ],
  };

  it('lists only own files, with the stored label and template', () => {
    expect(ownModels(status, {})).toEqual([
      { id: OWN, file: OWN, label: 'Mein-Modell', bytes: 2 * GIB },
    ]);
    const own = { [OWN]: { label: 'Mein Modell', template: 'llama3' as const } };
    expect(ownModels(status, { own })[0]).toMatchObject({
      label: 'Mein Modell',
      template: 'llama3',
    });
  });

  it('resolves catalogue ids and ready own files, nothing else', () => {
    expect(chatModelOf(LOCAL_MODELS[0]!.id, status, {})?.file).toBe(LOCAL_MODELS[0]!.file);
    expect(chatModelOf(OWN, status, {})).toBeUndefined(); // no template yet
    const own = { [OWN]: { label: 'X', template: 'chatml' as const } };
    expect(chatModelOf(OWN, status, { own })).toMatchObject({ file: OWN, template: 'chatml' });
    expect(chatModelOf(OWN, { models: [] }, { own })).toBeUndefined(); // not on this device
  });

  it('guesses a template from the name, or none', () => {
    expect(suggestTemplate('Qwen3-14B-Q4_K_M.gguf')).toBe('chatml-nothink');
    expect(suggestTemplate('Qwen2.5-7B-Instruct.gguf')).toBe('chatml');
    expect(suggestTemplate('Llama-3.1-SauerkrautLM-8b.gguf')).toBe('llama3');
    expect(suggestTemplate('gemma-3-4b-it.gguf')).toBe('gemma');
    expect(suggestTemplate('Mistral-Small-3.2.gguf')).toBe('mistral');
    expect(suggestTemplate('model.gguf')).toBeUndefined();
    expect(defaultOwnLabel('own-abc-2.gguf')).toBe('abc-2');
  });

  it('keeps only well-formed own entries in the stored prefs', () => {
    localStorage.setItem(
      'tm-local-model',
      JSON.stringify({
        own: {
          [OWN]: { label: 'A', template: 'llama3', sha256: 'f'.repeat(64) },
          'own-b.gguf': { label: 'B', template: 'nope', sha256: 'short' },
          'Qwen3-4B-Q4_K_M.gguf': { label: 'not own', template: 'chatml' },
          'own-c.gguf': 'broken',
        },
      }),
    );
    expect(readLocalPrefs().own).toEqual({
      [OWN]: { label: 'A', template: 'llama3', sha256: 'f'.repeat(64) },
      'own-b.gguf': { label: 'B' },
    });
  });
});

describe('importOwn', () => {
  it('remembers label, checksum and a guessed template, and never touches the device file', async () => {
    await install({ pick: { name: 'Llama-3-Sauerkraut.gguf', bytes: 3 * GIB } });
    const added = await useLocalModel.getState().importOwn();
    expect(added?.file).toBe('own-Llama-3-Sauerkraut.gguf');
    expect(getLocalPrefs().own?.[added!.file]).toEqual({
      label: 'Llama-3-Sauerkraut',
      template: 'llama3',
      sha256: 'e'.repeat(64),
    });
    expect(getLocalPrefs().file).toBe('');
    expect(useLocalModel.getState().status?.models.map((m) => m.file)).toEqual([added!.file]);
    expect(useLocalModel.getState().busy).toBeUndefined();
  });

  it('a closed dialog is no error; a refused file is', async () => {
    await install({ pick: null });
    expect(await useLocalModel.getState().importOwn()).toBeUndefined();
    expect(useLocalModel.getState().error).toBeUndefined();
    await install({ pick: { error: 'not-gguf' } });
    expect(await useLocalModel.getState().importOwn()).toBeUndefined();
    expect(useLocalModel.getState().error).toBe('not-gguf');
  });

  it('removing an own file forgets what this device knew of it', async () => {
    await install();
    const added = await useLocalModel.getState().importOwn();
    await useLocalModel.getState().remove(added!.file);
    expect(getLocalPrefs().own?.[added!.file]).toBeUndefined();
    expect(fake.downloads).toEqual([]);
  });
});
