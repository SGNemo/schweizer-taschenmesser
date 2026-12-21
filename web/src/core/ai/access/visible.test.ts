import { describe, expect, it } from 'vitest';
import { visibleManifests } from '@/core/modules/registry';
import { loadAiSchemas } from '@/core/ai/scope';
import { contextModules, EMPTY_SET, visibleFrom, visibleSet } from './visible';

await loadAiSchemas(visibleManifests);

describe('visible set', () => {
  it('is the chat ids intersected with the offered modules, in registry order', () => {
    const set = visibleFrom(visibleManifests, ['invoices', 'todos', 'nope']);
    expect(set.ids).toEqual(
      visibleManifests.filter((m) => ['todos', 'invoices'].includes(m.id)).map((m) => m.id),
    );
    expect(set.query.map((m) => m.id)).toEqual(set.ids);
    expect(set.context).toEqual([]);
  });

  it('holds a chatContext-only module (planner) in `context`, not in `query`', () => {
    const set = visibleFrom(visibleManifests, ['planner', 'todos']);
    expect(set.ids).toContain('planner');
    expect(set.query.map((m) => m.id)).toEqual(['todos']);
    expect(set.context.map((m) => m.id)).toEqual(['planner']);
  });

  it('never holds the vault, even when its id is passed in', () => {
    const set = visibleFrom(visibleManifests, ['accounts', 'todos']);
    expect(set.ids).not.toContain('accounts');
    expect(contextModules(visibleManifests).map((m) => m.id)).not.toContain('accounts');
  });

  it('leaves out a module that is not active, and is empty for a new chat', async () => {
    const active = visibleManifests.filter((m) => m.id !== 'todos');
    expect((await visibleSet(active, ['todos'])).ids).toEqual([]);
    expect(visibleFrom(visibleManifests, [])).toEqual(EMPTY_SET);
  });
});
