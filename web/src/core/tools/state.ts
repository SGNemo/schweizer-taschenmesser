import { updateSettings, useSettings } from '@/core/settings/settings';
import { useUiStore } from '@/stores/ui';
import { allTools } from './registry';
import {
  activeTools,
  DEFAULT_TOOLS,
  migrateToolIds,
  moveTool,
  orderTools,
  pinnedTools,
  reorderPinned,
  toolsSettingsSchema,
  withPinned,
  TOOLS_SCOPE,
  type ToolsSettings,
} from './layout';
import type { ToolManifest } from './types';

/** What the maturity filter for tools looks at. */
export interface ToolMaturityContext {
  /** "In Arbeit anzeigen" (`stores/ui.ts`). */
  showPreview: boolean;
  /** The saved choices: an explicit "on" keeps a preview tool listed. */
  saved: ToolsSettings;
}

/**
 * The one maturity rule for tools: a `preview` tool is listed only while "In Arbeit anzeigen" is
 * on or the user switched it on explicitly (`saved.enabled[id] === true`; `defaultEnabled` alone
 * is not a user choice). Hides in the toolbox, library, palette and settings; `allTools` and the
 * saved choices are never touched.
 */
export function isVisible(tool: ToolManifest, ctx: ToolMaturityContext): boolean {
  return tool.maturity !== 'preview' || ctx.showPreview || ctx.saved.enabled[tool.id] === true;
}

/** `allTools` without the preview tools the context hides, in manifest order. */
export const visibleTools = (ctx: ToolMaturityContext): ToolManifest[] =>
  allTools.filter((tool) => isVisible(tool, ctx));

export interface ToolsState {
  /** Everything listed right now (preview tools only with "In Arbeit anzeigen" or when on), in the saved order. */
  all: ToolManifest[];
  /** Only the enabled ones among `all`, in order (the toolbar). */
  active: ToolManifest[];
  saved: ToolsSettings;
  setEnabled(id: string, on: boolean): Promise<void>;
  move(id: string, dir: -1 | 1): Promise<void>;
  /** Saves a complete new order (drag and drop). */
  reorder(order: string[]): Promise<void>;
  /** The tools pinned to the overview that show (on and listed), in the quick bar's order. */
  pinned: ToolManifest[];
  isPinned(id: string): boolean;
  /** Pins a tool to the end of the overview's quick bar, or takes it out. */
  setPinned(id: string, on: boolean): Promise<void>;
  /** Saves the quick bar's new order (`ids`: the shown tools, dragged). */
  reorderPinned(ids: string[]): Promise<void>;
}

const storedPinned = (v: Readonly<Record<string, unknown>>): string[] | undefined =>
  migrateToolIds(toolsSettingsSchema.catch(DEFAULT_TOOLS).parse(v)).pinned;

export function useTools(): ToolsState | undefined {
  const [stored, patch] = useSettings(TOOLS_SCOPE, toolsSettingsSchema, DEFAULT_TOOLS);
  const showPreview = useUiStore((s) => s.showPreview);
  if (!stored) return undefined;
  const values = migrateToolIds(stored);
  const listed = visibleTools({ showPreview, saved: values });
  const all = orderTools(listed, values);
  const active = activeTools(listed, values);
  return {
    all,
    active,
    saved: values,
    setEnabled: (id, on) => patch({ enabled: { ...values.enabled, [id]: on } }),
    reorder: (order) => patch({ order }),
    pinned: pinnedTools(active, values),
    isPinned: (id) => (values.pinned ?? []).includes(id),
    // From the stored list inside the settings queue: two quick toggles never undo each other.
    setPinned: (id, on) =>
      updateSettings(
        TOOLS_SCOPE,
        (v) => ({ pinned: withPinned(storedPinned(v), id, on) }),
        DEFAULT_TOOLS,
      ),
    reorderPinned: (ids) => patch({ pinned: reorderPinned(values.pinned, ids) }),
    move: (id, dir) =>
      patch({
        order: moveTool(
          all.map((t) => t.id),
          id,
          dir,
        ),
      }),
  };
}
