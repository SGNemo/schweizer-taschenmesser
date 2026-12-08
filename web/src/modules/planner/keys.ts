/**
 * The planner's keys for the `?` sheet (QA 7 P17): texts only – the handlers live where they act (the page's room and
 * overview keys (Esc, W, H, [ ]) in `routes/PlannerPage.tsx`, `M` in `components/dragMove.ts`, J/K, Space and E in
 * `core/keyboard/shortcuts.ts`). `e2e/planner-keys.spec.ts` presses them; `__tests__/keys.test.ts` pins the list.
 */
import type { ModuleShortcut, ModuleShortcuts } from '@/core/modules/types';
import { t } from '@/strings';

export type PlannerKey =
  | 'rows'
  | 'done'
  | 'open'
  | 'move'
  | 'next'
  | 'prev'
  | 'back'
  | 'week'
  | 'today';

const KEYS: Readonly<Record<PlannerKey, readonly string[]>> = {
  rows: ['J', 'K'],
  // The space bar's name follows the language (`t.planner.keys.space`).
  done: [],
  open: ['Enter'],
  move: ['M'],
  next: [']'],
  prev: ['['],
  back: ['Esc'],
  week: ['W'],
  today: ['H'],
};

/** The sheet's rows in the order a day is worked through; texts are read when called (render time). */
export function plannerShortcutItems(): readonly ModuleShortcut[] {
  const k = t.planner.keys;
  return (Object.keys(KEYS) as PlannerKey[]).map((id) => ({
    id,
    keys: id === 'done' ? [k.space] : KEYS[id],
    text: k[id],
  }));
}

export const plannerShortcuts: ModuleShortcuts = {
  get title() {
    return t.planner.keys.title;
  },
  items: plannerShortcutItems,
};
