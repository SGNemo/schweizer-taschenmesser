import { describe, expect, it } from 'vitest';
import { allManifests, validateSettingFields } from '@/core/modules/registry';
import type { ModuleManifest, SettingField } from '@/core/modules/types';
import {
  hasSettingFields,
  loadSettingFields,
  settingFieldsOf,
  settingFieldsPending,
} from './fields';

const files = import.meta.glob('/src/modules/*/settingsFields.ts');
const withFile = Object.keys(files).map((f) => f.split('/')[3]!);
const sources = import.meta.glob<string>('/src/modules/*/settingsFields.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
});

describe('settings rows are a lazy chunk (start bundle)', () => {
  it('a module with rows declares them as a loader; an empty list is the only literal', () => {
    for (const m of allManifests) {
      const f = m.settings.fields;
      expect(typeof f === 'function' || f.length === 0, m.id).toBe(true);
    }
  });

  it('every settingsFields.ts belongs to a module that declares the loader, and the reverse', () => {
    const declared = allManifests.filter((m) => typeof m.settings.fields === 'function');
    expect(declared.map((m) => m.id).sort()).toEqual([...withFile].sort());
  });

  it('a row file imports nothing at runtime but the texts (any other start module split the start chunk)', () => {
    for (const [file, src] of Object.entries(sources)) {
      // `import x from`, `import 'x'` and `export … from` all load at runtime; `import type` does not.
      const runtime = [
        ...src.matchAll(
          /^(?:import (?!type\b)[^;]*?from |import |export (?!type\b)[^;]*?from )'([^']+)';/gms,
        ),
      ].map((m) => m[1]);
      expect(
        runtime.filter((from) => !/^@\/strings(\.[\w]+)?$/.test(from ?? '')),
        file,
      ).toEqual([]);
    }
  });

  it('every loaded list fits its manifest (rows exist, extras sit after a row)', async () => {
    await loadSettingFields(allManifests);
    for (const m of allManifests.filter(hasSettingFields)) {
      const fields = settingFieldsOf(m);
      expect(fields.length, m.id).toBeGreaterThan(0);
      expect(validateSettingFields(m, fields), m.id).toEqual([]);
    }
  });
});

describe('loading', () => {
  const row: SettingField = { key: 'a', label: 'A', type: 'boolean' };
  const fake = (id: string, fields: ModuleManifest['settings']['fields']) =>
    ({
      ...allManifests[0]!,
      id,
      settings: { ...allManifests[0]!.settings, fields },
    }) as ModuleManifest;

  it('reads as no rows while loading, but already counts as having some', async () => {
    const m = fake('lazy', () => Promise.resolve([row]));
    expect(hasSettingFields(m)).toBe(true);
    expect(settingFieldsOf(m)).toEqual([]);
    expect(settingFieldsPending([m])).toBe(true);
    await loadSettingFields([m]);
    expect(settingFieldsOf(m)).toEqual([row]);
    expect(settingFieldsPending([m])).toBe(false);
  });

  it('a failed load is settled (no endless wait) and tried again next time', async () => {
    let fail = true;
    const m = fake('flaky', () =>
      fail ? Promise.reject(new Error('offline')) : Promise.resolve([row]),
    );
    await expect(loadSettingFields([m])).resolves.toBeUndefined();
    expect(settingFieldsPending([m])).toBe(false);
    expect(settingFieldsOf(m)).toEqual([]);
    fail = false;
    await loadSettingFields([m]);
    expect(settingFieldsOf(m)).toEqual([row]);
  });

  it('an empty literal has no rows and nothing to load', () => {
    const m = fake('none', []);
    expect(hasSettingFields(m)).toBe(false);
    expect(settingFieldsPending([m])).toBe(false);
  });
});
