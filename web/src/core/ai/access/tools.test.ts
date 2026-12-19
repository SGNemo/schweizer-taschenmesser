import { describe, expect, it } from 'vitest';
import { visibleManifests } from '@/core/modules/registry';
import { loadAiSchemas } from '@/core/ai/scope';
import type { ToolDef } from '@/core/ai/providers/types';
import { HELP_TOPIC_IDS } from './help';
import { buildAccessTools } from './tools';
import { EMPTY_SET, visibleFrom } from './visible';

await loadAiSchemas(visibleManifests);

const names = (tools: ToolDef[]) => tools.map((t) => t.name);
const enumOf = (tools: ToolDef[], tool: string, prop = 'module') =>
  (
    tools.find((t) => t.name === tool)!.input_schema.properties as Record<
      string,
      { enum?: string[] }
    >
  )[prop]!.enum;

describe('tools of a visible set', () => {
  it('no module visible: only app_help and open', () => {
    const tools = buildAccessTools(EMPTY_SET);
    expect(names(tools)).toEqual(['app_help', 'open']);
    expect(enumOf(tools, 'app_help', 'topic')).toEqual(HELP_TOPIC_IDS);
  });

  it('module enums are the visible query modules; no create_entry, no propose_actions without writes', () => {
    const tools = buildAccessTools(
      visibleFrom(visibleManifests, ['todos', 'invoices', 'accounts']),
    );
    expect(names(tools)).toEqual([
      'run_query',
      'show_agenda',
      'run_computed',
      'search',
      'app_help',
      'open',
    ]);
    expect(enumOf(tools, 'run_query')).toEqual(['todos', 'invoices']);
  });

  it('run_computed only when a visible module has computed views', () => {
    expect(names(buildAccessTools(visibleFrom(visibleManifests, ['todos'])))).not.toContain(
      'run_computed',
    );
  });

  it('describe_module only on demand; module_context only for a visible chatContext module', () => {
    const set = visibleFrom(visibleManifests, ['todos', 'planner']);
    const tools = buildAccessTools(set, { describe: true });
    expect(enumOf(tools, 'describe_module')).toEqual(['todos']);
    expect(enumOf(tools, 'module_context')).toEqual(['planner']);
    expect(names(buildAccessTools(visibleFrom(visibleManifests, ['planner'])))).toEqual([
      'module_context',
      'app_help',
      'open',
    ]);
  });

  it('propose_actions only with writable modules, its enum = those', () => {
    const set = visibleFrom(visibleManifests, ['todos', 'invoices']);
    const tools = buildAccessTools(set, { writable: set.query.filter((m) => m.id === 'todos') });
    const write = tools.find((t) => t.name === 'propose_actions')!;
    const ops = (
      write.input_schema.properties as Record<
        string,
        { items: { properties: Record<string, { enum: string[] }> } }
      >
    ).ops!;
    expect(ops.items.properties.module!.enum).toEqual(['todos']);
    expect(names(tools)).not.toContain('create_entry');
  });
});
