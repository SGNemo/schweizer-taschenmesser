import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  closestCenter,
  DndContext,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from '@dnd-kit/core';
import { arrayMove, rectSortingStrategy, SortableContext, useSortable } from '@dnd-kit/sortable';
import { CSS as DndCss } from '@dnd-kit/utilities';
import { useTools } from '@/core/tools/state';
import type { ToolManifest } from '@/core/tools/types';
import { ToolLaunch } from '@/layout/tools/ToolLaunch';
import { ToolPlate } from '@/layout/tools/ToolPlate';
import { t } from '@/strings';
import styles from './PinnedTools.module.css';

/**
 * The tools pinned to the overview (pinned at the tool: its head in the toolbox, the "⋯" menu on `/tools`), as one
 * compact row of chips at the top of the page; a chip starts its tool right here, already at work (`ToolLaunch`:
 * no detour through the toolbox list; finished or closed, the overview is back). Order: drag a chip (mouse; on a touch screen
 * after a long press, so scrolling never moves one) or Alt+arrow key on a focused chip. Stored with the tools
 * (synced scope "tools", `pinned`). Nothing pinned (or nothing of it on): no row, no space.
 */
export function PinnedTools() {
  const tools = useTools();
  // The order just dragged, until the stored one has caught up (no jump back while it is written).
  const [held, setHeld] = useState<string[] | undefined>();
  const [said, setSaid] = useState('');
  const refocus = useRef<string | undefined>(undefined);
  // The tool started from a chip (its id); the toolbox panel is not involved.
  const [launched, setLaunched] = useState<string | undefined>();
  const launchedFrom = useRef<string | undefined>(undefined);
  // Closed: the dialog unmounts (no native focus return), so the chip it came from takes focus back.
  const endLaunch = useCallback(() => {
    refocus.current = launchedFrom.current;
    setLaunched(undefined);
  }, []);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
  );
  const stored = tools?.pinned ?? [];
  const storedIds = stored.map((tool) => tool.id);
  const ids = held && sameSet(held, storedIds) ? held : storedIds;
  const byId = new Map(stored.map((tool) => [tool.id, tool]));
  const shown = ids.flatMap((id) => byId.get(id) ?? []);
  const launchedTool = launched ? byId.get(launched) : undefined;
  const storedKey = storedIds.join('|');
  // adjusted during render (like `Dialog`): the stored order has caught up, the held one goes
  if (held && held.join('|') === storedKey) setHeld(undefined);
  useEffect(() => {
    const id = refocus.current;
    if (!id) return;
    refocus.current = undefined;
    Array.from(document.querySelectorAll<HTMLElement>('[data-pinned-tool]'))
      .find((el) => el.dataset.pinnedTool === id)
      ?.focus();
  });
  if (!tools || shown.length === 0) return null;

  const save = (next: string[], moved: ToolManifest) => {
    setHeld(next);
    setSaid(t.tools.pin.moved(moved.name, next.indexOf(moved.id) + 1, next.length));
    void tools.reorderPinned(next);
  };
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    const tool = byId.get(String(active.id));
    if (from < 0 || to < 0 || !tool) return;
    save(arrayMove(ids, from, to), tool);
  };
  const onKey = (tool: ToolManifest) => (e: KeyboardEvent) => {
    if (!e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    // Always ours, also at the bar's ends: Alt+← is "back" in Chromium and WebView2.
    e.preventDefault();
    const from = ids.indexOf(tool.id);
    // the row's reading direction: "left" is earlier in a left-to-right page
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
    const step = (e.key === 'ArrowRight') !== rtl ? 1 : -1;
    const to = from + step;
    if (from < 0 || to < 0 || to >= ids.length) return;
    refocus.current = tool.id;
    save(arrayMove(ids, from, to), tool);
  };

  return (
    <nav
      className={styles.bar}
      aria-label={t.tools.pin.bar}
      data-testid="pinned-tools"
      // A new order is shown at once and stored after it: set until the stored one is the shown one.
      data-saving={held ? '' : undefined}
    >
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={onDragEnd}
        // Without these, dnd-kit speaks its English defaults on a mouse or touch drag. The new place is
        // said by our own status below (`said`), so the end of a drag adds nothing here.
        accessibility={{
          announcements: pinAnnouncements(byId),
          screenReaderInstructions: { draggable: t.tools.pin.moveHint },
          container: document.body,
        }}
      >
        <SortableContext items={ids} strategy={rectSortingStrategy}>
          <ul className={styles.list} aria-describedby={hintId}>
            {shown.map((tool) => (
              <Chip
                key={tool.id}
                tool={tool}
                onOpen={() => {
                  launchedFrom.current = tool.id;
                  setLaunched(tool.id);
                }}
                onKeyDown={onKey(tool)}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      <p id={hintId} className="sr-only">
        {t.tools.pin.moveHint}
      </p>
      <p className="sr-only" aria-live="polite">
        {said}
      </p>
      {launchedTool ? <ToolLaunch tool={launchedTool} onClose={endLaunch} /> : null}
    </nav>
  );
}

const hintId = 'pinned-tools-hint';

function pinAnnouncements(byId: Map<string, ToolManifest>): Announcements {
  const name = (id: string | number) => byId.get(String(id))?.name ?? String(id);
  return {
    onDragStart: ({ active }) => t.homeEdit.picked(name(active.id)),
    onDragOver: () => undefined,
    onDragEnd: () => undefined,
    onDragCancel: () => t.homeEdit.cancelled,
  };
}

function Chip({
  tool,
  onOpen,
  onKeyDown,
}: {
  tool: ToolManifest;
  onOpen: () => void;
  onKeyDown: (e: KeyboardEvent) => void;
}) {
  const { setNodeRef, listeners, transform, transition, isDragging } = useSortable({ id: tool.id });
  return (
    <li
      ref={setNodeRef}
      className={styles.item}
      style={{ transform: DndCss.Transform.toString(transform), transition }}
      data-dragging={isDragging ? '' : undefined}
    >
      <button
        type="button"
        className={styles.chip}
        data-pinned-tool={tool.id}
        data-hue={tool.identity.hue}
        aria-label={t.tools.pin.open(tool.name)}
        onClick={onOpen}
        onKeyDown={onKeyDown}
        {...listeners}
      >
        <ToolPlate tool={tool} size="sm" />
        <span className={styles.name}>{tool.name}</span>
      </button>
    </li>
  );
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}
