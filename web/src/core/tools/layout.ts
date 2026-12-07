import { z } from 'zod';
import type { ToolManifest } from './types';

/** Synced `_settings` scope "tools": explicit on/off choices and the order of the tiles. */
export const toolsSettingsSchema = z.object({
  /** Tool id → on/off. Tools without an entry follow `defaultEnabled`. */
  enabled: z.record(z.string(), z.boolean()),
  /** Tool ids in display order (unknown ids are ignored, new tools go to the end). */
  order: z.array(z.string()),
  /**
   * Tools pinned to the overview's quick bar, in its order (`home/PinnedTools.tsx`). Optional: settings saved before
   * it read as "none pinned". A tool that is off or hidden keeps its place here and shows again when it is back.
   */
  pinned: z.array(z.string()).optional(),
});

export type ToolsSettings = z.output<typeof toolsSettingsSchema>;
export const TOOLS_SCOPE = 'tools';
export const DEFAULT_TOOLS: ToolsSettings = { enabled: {}, order: [] };

/** Old tool id → merged tool (`null` = dropped). Package 1 of the module plan merged 18 tools into 12. */
export const LEGACY_TOOL_IDS: Readonly<Record<string, string | null>> = {
  percent: 'calc',
  split: 'calc',
  base64: 'dev',
  json: 'dev',
  uuid: 'dev',
  hash: 'dev',
  scratch: null,
};

/**
 * Maps saved ids of removed tools to their successors when reading (nothing is written back until
 * the next normal save). An explicit choice for the new id wins; otherwise "on" if any source was on.
 */
export function migrateToolIds(saved: ToolsSettings): ToolsSettings {
  const legacy = Object.keys(LEGACY_TOOL_IDS);
  const touched =
    saved.order.some((id) => id in LEGACY_TOOL_IDS) ||
    (saved.pinned ?? []).some((id) => id in LEGACY_TOOL_IDS) ||
    Object.keys(saved.enabled).some((id) => id in LEGACY_TOOL_IDS);
  if (!touched) return saved;
  const enabled: Record<string, boolean> = {};
  const fromLegacy: Record<string, boolean> = {};
  for (const [id, on] of Object.entries(saved.enabled)) {
    if (!legacy.includes(id)) {
      enabled[id] = on;
      continue;
    }
    const target = LEGACY_TOOL_IDS[id];
    if (target) fromLegacy[target] = (fromLegacy[target] ?? false) || on;
  }
  for (const [id, on] of Object.entries(fromLegacy)) if (!(id in enabled)) enabled[id] = on;
  const order: string[] = [];
  for (const id of saved.order) {
    const next = id in LEGACY_TOOL_IDS ? LEGACY_TOOL_IDS[id] : id;
    if (next && !order.includes(next)) order.push(next);
  }
  const pinned: string[] = [];
  for (const id of saved.pinned ?? []) {
    const next = id in LEGACY_TOOL_IDS ? LEGACY_TOOL_IDS[id] : id;
    if (next && !pinned.includes(next)) pinned.push(next);
  }
  return { enabled, order, ...(saved.pinned ? { pinned } : {}) };
}

export const isEnabled = (tool: ToolManifest, saved: ToolsSettings): boolean =>
  saved.enabled[tool.id] ?? tool.defaultEnabled;

/** Saved order first (for tools that still exist), everything else by manifest order. */
export function orderTools(tools: readonly ToolManifest[], saved: ToolsSettings): ToolManifest[] {
  const index = new Map(saved.order.map((id, i) => [id, i]));
  return tools
    .map((tool, i) => ({ tool, i }))
    .sort((a, b) => {
      const ia = index.get(a.tool.id);
      const ib = index.get(b.tool.id);
      if (ia !== undefined && ib !== undefined) return ia - ib;
      if (ia !== undefined) return -1;
      if (ib !== undefined) return 1;
      return a.i - b.i;
    })
    .map((x) => x.tool);
}

export const activeTools = (tools: readonly ToolManifest[], saved: ToolsSettings): ToolManifest[] =>
  orderTools(tools, saved).filter((t) => isEnabled(t, saved));

/** Moves `id` one step up or down within the given (ordered) ids; returns the new full order. */
export function moveTool(orderedIds: readonly string[], id: string, dir: -1 | 1): string[] {
  const i = orderedIds.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= orderedIds.length) return [...orderedIds];
  const next = [...orderedIds];
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next;
}

/** The pinned tools that can show (on and listed: among `active`), in the quick bar's order. */
export const pinnedTools = (
  active: readonly ToolManifest[],
  saved: ToolsSettings,
): ToolManifest[] => (saved.pinned ?? []).flatMap((id) => active.filter((tool) => tool.id === id));

/**
 * The pinned ids of a stored settings row (legacy ids migrated). Read from `pinned` alone: a row holds only what
 * differs from the defaults, so the whole row does not parse as `ToolsSettings`, and falling back to the defaults
 * dropped every earlier pin (pin two tools, only the second stayed).
 */
export function pinnedOfRow(row: Readonly<Record<string, unknown>>): string[] | undefined {
  const raw = row.pinned;
  if (!Array.isArray(raw)) return undefined;
  const ids = raw.filter((id): id is string => typeof id === 'string');
  return migrateToolIds({ ...DEFAULT_TOOLS, pinned: ids }).pinned;
}

/** The pinned ids with `id` added at the end (`on`) or taken out. */
export function withPinned(
  pinned: readonly string[] | undefined,
  id: string,
  on: boolean,
): string[] {
  const rest = (pinned ?? []).filter((x) => x !== id);
  return on ? [...rest, id] : rest;
}

/**
 * The pinned ids after `shown` (the ones in the bar, in their new order) was reordered: the hidden ones (off right now)
 * keep their place among them, so switching a tool off and on again does not move it.
 */
export function reorderPinned(
  pinned: readonly string[] | undefined,
  shown: readonly string[],
): string[] {
  const visible = new Set(shown);
  const queue = [...shown];
  return (pinned ?? []).map((id) => (visible.has(id) ? queue.shift()! : id));
}
