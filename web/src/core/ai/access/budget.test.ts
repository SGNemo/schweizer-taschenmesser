/**
 * Per-module budget of the chat tool layer: a new module must not inflate every chat. Each module with an `aiSchema`
 * keeps its index line and its schema text (read form, and with its action list as `describe_module` returns it for a
 * writing chat) small. Tokens = characters / 3.5.
 *
 * Caps from the PR 1 measurement (2026-12-19), the smallest step of 5 every module met then; the concept's starting
 * point (index 25, schema 80) was below what existing modules use. Maxima measured: index line 46 (todos), schema 133
 * (finance), schema with actions 164 (finance). Lower a cap when the modules get shorter; never raise it for one module.
 */
import { describe, expect, it } from 'vitest';
import { visibleManifests } from '@/core/modules/registry';
import { aiModules, loadAiSchemas } from '@/core/ai/scope';
import { estimateTokens, indexLine, moduleSchemaText } from './upfront';

await loadAiSchemas(visibleManifests);
const modules = aiModules(visibleManifests);

const INDEX_LINE_TOKENS = 50;
const SCHEMA_TOKENS = 135;
const SCHEMA_WITH_ACTIONS_TOKENS = 165;

describe('per-module budget of the chat tool layer', () => {
  it('covers the modules with an aiSchema', () => {
    expect(modules.length).toBeGreaterThan(5);
  });

  it.each(modules.map((m) => [m.id, m] as const))('%s stays within its caps', (_id, m) => {
    expect(estimateTokens(indexLine(m))).toBeLessThanOrEqual(INDEX_LINE_TOKENS);
    expect(estimateTokens(moduleSchemaText(m))).toBeLessThanOrEqual(SCHEMA_TOKENS);
    expect(estimateTokens(moduleSchemaText(m, true))).toBeLessThanOrEqual(
      SCHEMA_WITH_ACTIONS_TOKENS,
    );
  });
});
