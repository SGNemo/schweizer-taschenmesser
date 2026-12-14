import { describe, expect, it } from 'vitest';
import { getManifest, visibleManifests } from '@/core/modules/registry';
import type { ChatContextSource, ModuleManifest } from '@/core/modules/types';
import { TODAY } from '@/core/ai/testing';
import {
  buildAttachment,
  chatContextBudget,
  CLOUD_CONTEXT_CHARS,
  contextModules,
  LOCAL_CONTEXT_CHARS,
} from '../context';

const plannerManifest = getManifest('planner')!;

/** A manifest that only offers `chatContext` (unique ids: the source loader caches per id). */
function fake(id: string, source: ChatContextSource): ModuleManifest {
  return {
    ...plannerManifest,
    id,
    name: id,
    contributions: { chatContext: () => Promise.resolve({ default: source }) },
  } as unknown as ModuleManifest;
}

function recorder(text = 'Ein Satz.', dropped?: string) {
  const seen: { options: readonly string[]; budget: number }[] = [];
  const source: ChatContextSource = {
    options: [{ id: 'notes', label: () => 'n', hint: () => 'h' }],
    async build({ options, budget }) {
      seen.push({ options, budget });
      return { text, ...(dropped ? { dropped } : {}) };
    },
  };
  return { seen, source };
}

const deps = (manifests: ModuleManifest[], engine: 'local' | 'router') => ({
  manifests,
  known: manifests,
  today: TODAY,
  engine,
});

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

describe('buildAttachment with chatContext modules', () => {
  it('asks each allowed module for its share of the engine budget: cloud and local differ', async () => {
    const a = recorder();
    const b = recorder();
    const manifests = [fake('ctxa', a.source), fake('ctxb', b.source)];
    await buildAttachment('Frage', ['ctxa', 'ctxb'], deps(manifests, 'router'));
    await buildAttachment('Frage', ['ctxa', 'ctxb'], deps(manifests, 'local'));
    expect(a.seen.map((s) => s.budget)).toEqual([
      Math.floor(chatContextBudget('router') / 2),
      Math.floor(chatContextBudget('local') / 2),
    ]);
    expect(b.seen[0]!.budget).toBe(a.seen[0]!.budget);
    expect(a.seen[1]!.budget).toBeLessThan(a.seen[0]!.budget);
  });

  it('never asks or includes a module that is not allowed for this chat', async () => {
    const a = recorder('Text von A.');
    const b = recorder('Text von B.');
    const manifests = [fake('ctxc', a.source), fake('ctxd', b.source)];
    const got = await buildAttachment('Frage', ['ctxc'], deps(manifests, 'router'));
    expect(got?.text).toBe('Text von A.');
    expect(b.seen).toHaveLength(0);
    // A single module gets the whole budget.
    expect(a.seen[0]!.budget).toBe(chatContextBudget('router'));
    expect(await buildAttachment('Frage', [], deps(manifests, 'router'))).toBeUndefined();
  });

  it('passes only the switches the module knows and carries the dropped notes along', async () => {
    const r = recorder('Kurz.', '3 Dinge aus „Nächste Wochen“');
    const manifests = [fake('ctxe', r.source)];
    const got = await buildAttachment('Frage', ['ctxe'], {
      ...deps(manifests, 'local'),
      options: { ctxe: ['notes', 'passwords', 'blockers'] },
    });
    expect(r.seen[0]!.options).toEqual(['notes']);
    expect(got).toEqual({
      text: 'Kurz.',
      dropped: ['3 Dinge aus „Nächste Wochen“'],
      failed: [],
    });
  });

  it('cuts a text that ignores its share, and names a module that fails and skips one with nothing to say', async () => {
    const long = recorder('x'.repeat(chatContextBudget('local') * 2));
    const broken: ChatContextSource = {
      build: () => Promise.reject(new Error('boom')),
    };
    const empty: ChatContextSource = { build: async () => ({ text: '  ' }) };
    const manifests = [fake('ctxf', long.source), fake('ctxg', broken), fake('ctxh', empty)];
    const got = await buildAttachment('Frage', ['ctxf', 'ctxg', 'ctxh'], deps(manifests, 'local'));
    const share = Math.floor(chatContextBudget('local') / 3);
    expect(got!.text.length).toBeLessThanOrEqual(share + 2);
    expect(got!.text.endsWith('…')).toBe(true);
    // A module that fails is named (never a silent „nothing found“); one with nothing to say is not.
    expect(got!.failed).toEqual(['ctxg']);
    expect(await buildAttachment('Frage', ['ctxg', 'ctxh'], deps(manifests, 'local'))).toEqual({
      text: '',
      dropped: [],
      failed: ['ctxg'],
    });
    expect(await buildAttachment('Frage', ['ctxh'], deps(manifests, 'local'))).toBeUndefined();
  });

  it('the vault is refused by id even when its manifest offers chatContext', async () => {
    const r = recorder('GEHEIM');
    const accounts = fake('accounts', r.source);
    expect(contextModules([accounts]).map((m) => m.id)).not.toContain('accounts');
    expect(
      await buildAttachment('Frage', ['accounts'], deps([accounts], 'router')),
    ).toBeUndefined();
    expect(r.seen).toHaveLength(0);
  });

  it('offers the planner as a context choice next to the query modules', () => {
    const ids = contextModules(visibleManifests).map((m) => m.id);
    expect(ids).toContain('planner');
    expect(ids).not.toContain('accounts');
  });
});
