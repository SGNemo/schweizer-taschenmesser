import { describe, expect, it } from 'vitest';
import { getManifest, visibleManifests } from '@/core/modules/registry';
import type { ModuleManifest } from '@/core/modules/types';
import {
  chatContextBudget,
  CLOUD_CONTEXT_CHARS,
  contextModules,
  LOCAL_CONTEXT_CHARS,
} from '../context';

describe('chatContextBudget', () => {
  it('cloud is generous, local follows the context window and stays smaller', () => {
    expect(chatContextBudget('router')).toBe(CLOUD_CONTEXT_CHARS);
    const local = chatContextBudget('local');
    expect(local).toBeGreaterThan(0);
    expect(local).toBeLessThan(CLOUD_CONTEXT_CHARS);
    // 4096 − 1200 − 1100 tokens at 2.5 characters: pinned so a change of the window is a conscious one.
    expect(local).toBe(Math.floor((4096 - 1200 - 1100) * 2.5));
    expect(LOCAL_CONTEXT_CHARS).toBeLessThanOrEqual(CLOUD_CONTEXT_CHARS);
  });
});

describe('chatContext modules as context choices', () => {
  it('the vault is refused by id even when its manifest offers chatContext', () => {
    const accounts = {
      ...getManifest('planner')!,
      id: 'accounts',
      name: 'accounts',
      contributions: {
        chatContext: () =>
          Promise.resolve({ default: { build: async () => ({ text: 'GEHEIM' }) } }),
      },
    } as unknown as ModuleManifest;
    expect(contextModules([accounts]).map((m) => m.id)).not.toContain('accounts');
  });

  it('offers the planner as a context choice next to the query modules', () => {
    const ids = contextModules(visibleManifests).map((m) => m.id);
    expect(ids).toContain('planner');
    expect(ids).not.toContain('accounts');
  });
});
