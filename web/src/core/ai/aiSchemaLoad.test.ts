import { describe, expect, it } from 'vitest';
import { allManifests, validateAiSchema } from '@/core/modules/registry';
import type { ModuleAiSchema, ModuleManifest } from '@/core/modules/types';
import {
  aiModules,
  aiSchemaOf,
  aiSchemasPending,
  declaresAiSchema,
  hasAiSchema,
  loadAiSchemas,
} from './scope';

const files = import.meta.glob('/src/modules/*/ai.ts');
const withFile = Object.keys(files).map((f) => f.split('/')[3]!);

describe('lazy aiSchema (manifest contract)', () => {
  it('every module declares its schema as a loader, never as an object in the start bundle', () => {
    for (const m of allManifests.filter(declaresAiSchema)) {
      expect(typeof m.aiSchema, m.id).toBe('function');
    }
  });

  it('every ai.ts belongs to a module that declares it, and the reverse', () => {
    const declared = allManifests.filter(declaresAiSchema).map((m) => m.id);
    expect([...declared].sort()).toEqual([...withFile].sort());
  });

  it('every loaded schema fits its manifest (collections, title fields, personal data, actions)', async () => {
    await loadAiSchemas(allManifests);
    for (const m of allManifests.filter(declaresAiSchema)) {
      const schema = aiSchemaOf(m);
      expect(schema, m.id).toBeDefined();
      expect(validateAiSchema(m, schema!), m.id).toEqual([]);
    }
  });

  it('the password vault and the disk module declare none', () => {
    for (const id of ['accounts', 'disk']) {
      const m = allManifests.find((x) => x.id === id);
      if (m) expect(declaresAiSchema(m), id).toBe(false);
    }
  });
});

describe('loading', () => {
  const schema: ModuleAiSchema = { description: 'x', collections: {} };
  const fake = (id: string, aiSchema: ModuleManifest['aiSchema']) =>
    ({ id, aiSchema }) as unknown as ModuleManifest;

  it('a module reads as having no schema until it is loaded', async () => {
    const m = fake('later', () => Promise.resolve(schema));
    expect(hasAiSchema(m)).toBe(false);
    expect(aiModules([m])).toEqual([]);
    await loadAiSchemas([m]);
    expect(aiSchemaOf(m)).toBe(schema);
    expect(aiModules([m])).toHaveLength(1);
  });

  it('gives the same resolved object on every call', async () => {
    const m = fake('same', () => Promise.resolve(schema));
    await loadAiSchemas([m]);
    expect(aiModules([m])[0]).toBe(aiModules([m])[0]);
  });

  it('loads each schema once, even with parallel calls', async () => {
    let calls = 0;
    const m = fake('once', () => {
      calls++;
      return Promise.resolve(schema);
    });
    await Promise.all([loadAiSchemas([m]), loadAiSchemas([m])]);
    await loadAiSchemas([m]);
    expect(calls).toBe(1);
  });

  it('a chunk that fails to load keeps the module away from the AI and is tried again', async () => {
    let fail = true;
    const m = fake('flaky', () =>
      fail ? Promise.reject(new Error('offline')) : Promise.resolve(schema),
    );
    expect(aiSchemasPending([m])).toBe(true);
    await expect(loadAiSchemas([m])).resolves.toBeUndefined();
    expect(aiModules([m])).toEqual([]);
    expect(aiSchemasPending([m])).toBe(false); // failed is settled, not "still loading"
    fail = false;
    await loadAiSchemas([m]);
    expect(aiModules([m])).toHaveLength(1);
  });

  it('a literal schema (tests) counts as loaded', () => {
    const m = fake('literal', schema);
    expect(aiSchemaOf(m)).toBe(schema);
    expect(aiModules([m])).toHaveLength(1);
  });
});
