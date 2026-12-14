import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MODULE_HUES, SIGNATURES } from '@/core/modules/types';
import { TOOL_CATEGORIES as SCRIPT_CATEGORIES } from '../../../scripts/lib/checkTools';
import { orderForPanel } from '@/layout/tools/panelLogic';
import { allTools } from './registry';
import { toolKeywords } from './keywords';
import { TOOL_CATEGORIES } from './types';
import {
  activeTools,
  DEFAULT_TOOLS,
  isEnabled,
  LEGACY_TOOL_IDS,
  migrateToolIds,
  moveTool,
  orderTools,
  pinnedTools,
  reorderPinned,
  toolsSettingsSchema,
  withPinned,
  pinnedOfRow,
} from './layout';

describe('tool registry', () => {
  it('discovers all tools with unique ids and orders', () => {
    const ids = allTools.map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(allTools.map((x) => x.order)).size).toBe(allTools.length);
    expect(ids).toHaveLength(16);
    expect(ids).toEqual(
      expect.arrayContaining([
        'calc',
        'dev',
        'currency',
        'timer',
        'qr',
        'diff',
        'regex',
        'persona',
      ]),
    );
    for (const gone of Object.keys(LEGACY_TOOL_IDS)) expect(ids).not.toContain(gone);
    for (const tool of allTools) {
      expect(tool.id, tool.id).toMatch(/^[a-z0-9]+$/);
      expect(tool.name.length).toBeGreaterThan(0);
      expect(tool.description.length).toBeGreaterThan(10);
    }
  });

  it('turns on the everyday tools and leaves the rest to the library', () => {
    const on = activeTools(allTools, DEFAULT_TOOLS).map((x) => x.id);
    expect(on).toEqual(['calc', 'currency', 'timer', 'qr']);
    expect(allTools.filter((x) => x.group === 'dev').every((x) => !x.defaultEnabled)).toBe(true);
  });

  it('only the currency tool needs the network', () => {
    expect(allTools.filter((x) => !x.offline).map((x) => x.id)).toEqual(['currency']);
  });
});

describe('tool layout', () => {
  const settings = (enabled: Record<string, boolean>, order: string[] = []) =>
    toolsSettingsSchema.parse({ enabled, order });

  it('explicit choices beat the default', () => {
    const calc = allTools.find((x) => x.id === 'calc')!;
    const dice = allTools.find((x) => x.id === 'dice')!;
    expect(isEnabled(calc, settings({ calc: false }))).toBe(false);
    expect(isEnabled(dice, settings({ dice: true }))).toBe(true);
  });

  it('saved order first, unknown ids ignored, new tools at the end', () => {
    const ids = orderTools(allTools, settings({}, ['qr', 'gone', 'calc'])).map((x) => x.id);
    expect(ids.slice(0, 2)).toEqual(['qr', 'calc']);
    expect(ids).toHaveLength(allTools.length);
    expect(ids).not.toContain('gone');
  });

  it('moves one step and stays inside the list', () => {
    expect(moveTool(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(moveTool(['a', 'b', 'c'], 'a', -1)).toEqual(['a', 'b', 'c']);
    expect(moveTool(['a', 'b', 'c'], 'c', 1)).toEqual(['a', 'b', 'c']);
    expect(moveTool(['a', 'b', 'c'], 'x', 1)).toEqual(['a', 'b', 'c']);
  });
});

describe('tool id migration', () => {
  const settings = (enabled: Record<string, boolean>, order: string[] = []) =>
    toolsSettingsSchema.parse({ enabled, order });

  it('leaves current settings untouched', () => {
    const saved = settings({ qr: false }, ['qr', 'calc']);
    expect(migrateToolIds(saved)).toBe(saved);
  });

  it('maps removed ids to their successors, drops scratch, dedupes the order', () => {
    const out = migrateToolIds(
      settings({ percent: true, split: false, base64: true, scratch: true, qr: false }, [
        'calc',
        'scratch',
        'percent',
        'hash',
        'qr',
        'base64',
        'split',
      ]),
    );
    expect(out.enabled).toEqual({ qr: false, calc: true, dev: true });
    expect(out.order).toEqual(['calc', 'dev', 'qr']);
  });

  it('an explicit choice for the new id wins; an old "off" stays off', () => {
    expect(migrateToolIds(settings({ calc: false, percent: true })).enabled).toEqual({
      calc: false,
    });
    expect(migrateToolIds(settings({ hash: false })).enabled).toEqual({ dev: false });
  });
});

describe('tool identity v3', () => {
  it('the check script knows the same lists as the contract', () => {
    expect(SCRIPT_CATEGORIES).toEqual([...TOOL_CATEGORIES]);
  });

  const tokens = readFileSync('src/ui/tokens.css', 'utf8');

  it('every tool has a category, a palette hue, a signature and keywords', () => {
    for (const tool of allTools) {
      const { hue, hue2, signature } = tool.identity;
      expect(TOOL_CATEGORIES, tool.id).toContain(tool.category);
      expect(MODULE_HUES, tool.id).toContain(hue);
      if (hue2) {
        expect(MODULE_HUES, tool.id).toContain(hue2);
        expect(hue2, tool.id).not.toBe(hue);
      }
      // One signature library for modules and tools (identity v3.1).
      expect(SIGNATURES, tool.id).toContain(signature);
      expect(tool.keywords.length, tool.id).toBeGreaterThan(1);
    }
  });

  it('every hue a tool uses is a token in both themes (contrast is pinned by tokens.test.ts)', () => {
    const used = new Set(
      allTools.flatMap((x) => [x.identity.hue, x.identity.hue2 ?? x.identity.hue]),
    );
    for (const hue of used) {
      const defs = tokens.match(new RegExp(`--mod-${hue}:`, 'g')) ?? [];
      expect(defs.length, `--mod-${hue} defined for light and dark`).toBeGreaterThanOrEqual(2);
    }
  });

  it('only code-like tools use the mono type, and neighbours differ in hue', () => {
    for (const tool of allTools.filter((x) => x.identity.type === 'mono'))
      expect(tool.category, tool.id).toBe('entwickler');
    for (let i = 1; i < allTools.length; i++)
      expect(allTools[i]!.identity.hue, allTools[i]!.id).not.toBe(allTools[i - 1]!.identity.hue);
    // … and in the order the panel shows them (by category).
    const shown = orderForPanel(allTools);
    for (let i = 1; i < shown.length; i++)
      expect(shown[i]!.identity.hue, shown[i]!.id).not.toBe(shown[i - 1]!.identity.hue);
  });

  it('splits the comma separated keyword strings', () => {
    expect(toolKeywords(' a, b ,,c ')).toEqual(['a', 'b', 'c']);
    expect(toolKeywords('')).toEqual([]);
  });
});

describe('pinned ids migration', () => {
  it('migrates pinned legacy ids too: successor in place, dropped ones gone, no duplicates', () => {
    const out = migrateToolIds(
      toolsSettingsSchema.parse({
        enabled: {},
        order: [],
        pinned: ['qr', 'scratch', 'hash', 'dev', 'percent', 'calc'],
      }),
    );
    expect(out.pinned).toEqual(['qr', 'dev', 'calc']);
  });

  it('settings without pinned stay without it after a migration', () => {
    expect(
      migrateToolIds(toolsSettingsSchema.parse({ enabled: { hash: true }, order: [] })).pinned,
    ).toBeUndefined();
  });
});

describe('pinned tools', () => {
  const pick = (...ids: string[]) => ids.map((id) => allTools.find((x) => x.id === id)!);
  const withPins = (pinned?: string[]) =>
    toolsSettingsSchema.parse({ enabled: {}, order: [], pinned });

  it('pinnedTools lists the pinned ones that are active, in the pinned order', () => {
    const active = pick('calc', 'qr', 'dice');
    expect(pinnedTools(active, withPins(['dice', 'calc'])).map((x) => x.id)).toEqual([
      'dice',
      'calc',
    ]);
    // not active (off/hidden) and unknown ids are left out; nothing pinned: nothing
    expect(pinnedTools(active, withPins(['gone', 'qr', 'dev'])).map((x) => x.id)).toEqual(['qr']);
    expect(pinnedTools(active, withPins())).toEqual([]);
  });

  it('pinnedOfRow reads the pins of a partial stored row (only what differs from the defaults)', () => {
    // A row with nothing but `pinned` does not parse as the whole settings: the pins must survive it.
    expect(pinnedOfRow({ pinned: ['calc'] })).toEqual(['calc']);
    expect(withPinned(pinnedOfRow({ pinned: ['calc'] }), 'timer', true)).toEqual(['calc', 'timer']);
    expect(pinnedOfRow({})).toBeUndefined();
    expect(pinnedOfRow({ pinned: ['calc', 7, null] })).toEqual(['calc']);
  });

  it('withPinned adds at the end, removes, and never duplicates', () => {
    expect(withPinned(undefined, 'qr', true)).toEqual(['qr']);
    expect(withPinned(['qr', 'calc'], 'dice', true)).toEqual(['qr', 'calc', 'dice']);
    // pinning again moves nothing twice: one entry, at the end
    expect(withPinned(['qr', 'calc'], 'qr', true)).toEqual(['calc', 'qr']);
    expect(withPinned(['qr', 'calc'], 'qr', false)).toEqual(['calc']);
    expect(withPinned(['qr'], 'gone', false)).toEqual(['qr']);
    expect(withPinned(undefined, 'qr', false)).toEqual([]);
  });

  it('reorderPinned reorders the shown ones; hidden ids keep their place', () => {
    expect(reorderPinned(['a', 'b', 'c'], ['c', 'a', 'b'])).toEqual(['c', 'a', 'b']);
    // "x" (off right now) stays at index 1 while a and c swap
    expect(reorderPinned(['a', 'x', 'c'], ['c', 'a'])).toEqual(['c', 'x', 'a']);
    expect(reorderPinned(undefined, ['a'])).toEqual([]);
  });
});
