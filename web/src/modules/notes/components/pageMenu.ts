import type { RowMenuItem } from '@/ui';
import { sendToDeviceItems } from '@/core/exchange/send';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { markdownToPlain } from '../editor/markdown';
import { SORT_MODES, type SortMode } from '../logic';
import { TEMPLATE_IDS, type TemplateId } from '../templates';
import type { Stored } from '@/core/db/types';
import type { Note } from '../schema';

export interface PageMenuActions {
  onTogglePin: (page: Stored<Note>) => void;
  onMove: (page: Stored<Note>) => void;
  onDelete: (page: Stored<Note>) => void;
  /** „In den Plan“; only passed while the planner is on. */
  onPlan?: (page: Stored<Note>) => void;
}

/**
 * The "⋯" menu of one notes page (the row in the list): pin and move first, delete last and apart. It is a plain list,
 * so a further entry (planner package 3: "In den Plan") is one more item before `delete` – no layout change; the menu
 * grows downwards and opens upwards near the bottom bar on its own.
 */
export function pageMenuItems(page: Stored<Note>, a: PageMenuActions): RowMenuItem[] {
  return [
    {
      id: 'pin',
      label: page.pinned ? t.notes.unpin : t.notes.pin,
      onSelect: () => a.onTogglePin(page),
    },
    { id: 'move', label: t.notes.moveTo, onSelect: () => a.onMove(page) },
    // New page actions go here (before delete).
    ...(a.onPlan
      ? [{ id: 'plan', label: t.notes.plan.action, onSelect: () => a.onPlan!(page) }]
      : []),
    // „An dein Handy senden“ (device exchange, package 3): the page as plain text; only while a device may take it
    ...sendToDeviceItems(
      () => {
        const body = [page.title.trim(), markdownToPlain(page.body ?? '').trim()]
          .filter(Boolean)
          .join('\n\n');
        return body || null;
      },
      (line) => useUiStore.getState().toast(line),
    ),
    { id: 'delete', label: t.actions.delete, danger: true, onSelect: () => a.onDelete(page) },
  ];
}

export interface HeadMenuOptions {
  /** „Verlauf“ of the open page; absent while no stored page is open. */
  onHistory?: () => void;
  /** Writing mode and full screen: only where the list and the page stand side by side. */
  writing?: { on: boolean; toggle: () => void; fullscreen: () => void };
  /** „Schmierzettel leeren“ while the scratch pad is open. */
  onClearScratch?: () => void;
  onNewPage: () => void;
  onTemplate: (id: TemplateId) => void;
  sort: SortMode;
  onSort: (mode: SortMode) => void;
}

/**
 * The head's "⋯" beside the gear (QA 7 M8, HD3): everything rare of the page in one menu – history, writing mode, full
 * screen and „Schmierzettel leeren“ first, then the templates and the sort order. In the page stay only „Liste/Karten“
 * and the search.
 */
export function headMenuItems(o: HeadMenuOptions): RowMenuItem[] {
  return [
    ...(o.onHistory ? [{ id: 'history', label: t.notes.history, onSelect: o.onHistory }] : []),
    ...(o.writing
      ? [
          {
            id: 'writing',
            label: t.notes.writingMode,
            checked: o.writing.on,
            onSelect: o.writing.toggle,
          },
          { id: 'fullscreen', label: t.notes.fullscreen, onSelect: o.writing.fullscreen },
        ]
      : []),
    ...(o.onClearScratch
      ? [{ id: 'clear', label: t.notes.scratchClear, onSelect: o.onClearScratch }]
      : []),
    {
      id: 'blank',
      label: t.notes.templates.blank,
      onSelect: o.onNewPage,
      group: t.notes.templates.button,
    },
    ...TEMPLATE_IDS.map((id) => ({
      id,
      label: t.notes.templates[id],
      onSelect: () => o.onTemplate(id),
      group: t.notes.templates.button,
    })),
    ...SORT_MODES.map((m) => ({
      id: `sort-${m}`,
      label:
        m === 'recent'
          ? t.notes.sortRecent
          : m === 'title'
            ? t.notes.sortTitle
            : t.notes.sortManual,
      onSelect: () => o.onSort(m),
      checked: o.sort === m,
      group: t.notes.sort,
    })),
  ];
}
