import { describe, expect, it, vi } from 'vitest';
import { allManifests } from './registry';
import { collectArrivals } from './arrivals';
import type { ArrivalsSource, ModuleManifest } from './types';

const source = (page: string): ArrivalsSource => ({
  page,
  list: async () => [],
  subscribe: () => () => undefined,
  open: async () => undefined,
  reveal: async () => undefined,
});

const mk = (
  id: string,
  load: NonNullable<ModuleManifest['contributions']>['arrivals'] | undefined,
): ModuleManifest =>
  ({
    ...allManifests[0]!,
    id,
    contributions: load ? { arrivals: load } : undefined,
  }) as ModuleManifest;

describe('collectArrivals', () => {
  it('skips modules without the contribution', async () => {
    const ok = mk('ok', async () => ({ default: source('/ok') }));
    const none = mk('none', undefined);
    const found = await collectArrivals([none, ok]);
    expect(found.map((f) => f.moduleId)).toEqual(['ok']);
    expect(found[0]!.source.page).toBe('/ok');
  });

  it('never asks `accounts`, even if it had a source', async () => {
    const load = vi.fn(async () => ({ default: source('/accounts') }));
    const found = await collectArrivals([mk('accounts', load)]);
    expect(found).toEqual([]);
    expect(load).not.toHaveBeenCalled();
  });

  it('a failing loader does not break the others', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const bad = mk('bad', async () => {
      throw new Error('boom');
    });
    const ok = mk('ok', async () => ({ default: source('/ok') }));
    const found = await collectArrivals([bad, ok]);
    expect(found.map((f) => f.moduleId)).toEqual(['ok']);
    // silent on purpose: the source may be the exchange, whose names never reach diagnostics
    expect(err).not.toHaveBeenCalled();
    err.mockRestore();
  });
});
