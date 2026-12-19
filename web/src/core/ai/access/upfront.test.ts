import { describe, expect, it } from 'vitest';
import { visibleManifests } from '@/core/modules/registry';
import { aiModules, loadAiSchemas } from '@/core/ai/scope';
import { buildSchemaText } from '@/core/ai/prompt';
import {
  buildIndexText,
  buildUpfront,
  estimateTokens,
  indexLine,
  INLINE_SCHEMA_TOKENS,
  moduleSchemaText,
} from './upfront';
import { contextModules, visibleFrom } from './visible';

await loadAiSchemas(visibleManifests);

describe('up-front text', () => {
  it('index: one `id: description` line per visible module; planner by its manifest description', () => {
    const set = visibleFrom(visibleManifests, ['todos', 'planner']);
    const planner = visibleManifests.find((m) => m.id === 'planner')!;
    const lines = buildIndexText(set).split('\n');
    expect(lines).toHaveLength(2);
    expect(lines).toContain(`planner: ${planner.description}`);
    expect(lines).toContain(`todos: ${set.query[0]!.aiSchema.description}`);
    expect(indexLine(set.query[0]!)).toBe(`todos: ${set.query[0]!.aiSchema.description}`);
  });

  it('a small set gets its schema inline (the assistant format); chatContext-only modules stay in the index', () => {
    const set = visibleFrom(visibleManifests, ['todos', 'planner']);
    const up = buildUpfront(set);
    expect(up.onDemand).toBe(false);
    expect(up.schema).toBe(buildSchemaText(set.query));
    expect(up.index).toMatch(/^planner: /);
    expect(up.actions).toBe('');
  });

  it('the local model always reads on demand', () => {
    const up = buildUpfront(visibleFrom(visibleManifests, ['todos']), { onDemand: true });
    expect(up).toMatchObject({ schema: '', onDemand: true });
    expect(up.index).toMatch(/^todos: /);
  });

  it('all modules exceed the inline budget: index only, schema on demand', () => {
    const set = visibleFrom(
      visibleManifests,
      contextModules(visibleManifests).map((m) => m.id),
    );
    expect(estimateTokens(buildSchemaText(set.query))).toBeGreaterThanOrEqual(INLINE_SCHEMA_TOKENS);
    const up = buildUpfront(set);
    expect(up.onDemand).toBe(true);
    expect(up.schema).toBe('');
    expect(up.index.split('\n')).toHaveLength(set.manifests.length);
  });

  it('with writes the action list comes along; describe_module text adds a module’s actions', () => {
    const set = visibleFrom(visibleManifests, ['todos']);
    const up = buildUpfront(set, { writable: set.query });
    expect(up.actions).toMatch(/^todos: /);
    const todos = aiModules(visibleManifests).find((m) => m.id === 'todos')!;
    expect(moduleSchemaText(todos)).toBe(buildSchemaText([todos]));
    expect(moduleSchemaText(todos, true)).toMatch(/\n {2}actions: /);
  });
});
