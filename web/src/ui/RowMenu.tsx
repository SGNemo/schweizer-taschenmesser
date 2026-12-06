import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { menuSide, type MenuSide } from '@/core/shell/menuPlacement';
import { useBackClose } from '@/core/shell/useBackClose';
import { t } from '@/strings';
import { IconButton } from './Button';
import { Icon } from './icons';
import styles from './RowMenu.module.css';

export interface RowMenuItem {
  id: string;
  label: string;
  onSelect: () => void;
  /** Destructive entries are marked with the danger colour and a text hint in the label. */
  danger?: boolean;
  /** Entries with a heading start a new group (`Später`, `Bewegen` …). */
  group?: string;
  /** Marks the current choice (list filter, a switch that is on): `menuitemcheckbox` with `aria-checked`. */
  checked?: boolean;
  /** Said, not offered (a link whose target is gone): `aria-disabled`, still reachable by the arrow keys. */
  disabled?: boolean;
  /** The entry's keyboard key on the focused row („M“): shown beside the label (not on touch), `aria-keyshortcuts`. */
  shortcut?: string;
  /**
   * A second level (QA 7 P14, „Mehr …“): picking the entry, or → on it, shows these in place of the first level, led
   * by „Zurück“ (← does the same). `onSelect` is not called for such an entry.
   */
  items?: RowMenuItem[];
}

/**
 * Overflow menu of a row ("⋯"): opens from the button, from a right-click or a long press on the
 * row (the browser sends `contextmenu`). Arrow keys move, Enter picks, Esc closes and returns the
 * focus. Every entry is also reachable without this menu (swipe, edit dialog); it is a shortcut.
 */
/** Gap between trigger and menu (`--space-1` in the stylesheet), counted when measuring the side. */
const MENU_GAP_PX = 8;

export function RowMenu({
  label,
  items,
  open,
  onOpenChange,
}: {
  label: string;
  items: RowMenuItem[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const root = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [side, setSide] = useState<MenuSide>('down');
  // The second level shown (the id of its entry on the first level), or none; read from the current `items` on every
  // render, so a re-render while it is open shows the entries as they are now. A closed menu opens on the first level.
  const [levelId, setLevel] = useState<string | undefined>();
  const level =
    levelId === undefined ? undefined : items.find((i) => i.id === levelId && i.items?.length);
  // Where the focus goes after a level change: the first entry (opened), or the entry that opened it (back).
  const focusNext = useRef<string | undefined>(undefined);
  if (!open && levelId !== undefined) setLevel(undefined);

  // Near the bottom bar the menu opens upwards (thumb zone); measured before paint, so it never jumps.
  useLayoutEffect(() => {
    if (!open || !list.current || !button.current) return;
    const rect = button.current.getBoundingClientRect();
    // The menu is clipped by the page's scroll area, so measure against that, not the screen.
    let scroller: HTMLElement | null = button.current.parentElement;
    while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY))
      scroller = scroller.parentElement;
    const area = scroller?.getBoundingClientRect();
    const screen = window.visualViewport?.height ?? window.innerHeight;
    const top = area?.top ?? 0;
    const bottom = Math.min(area?.bottom ?? screen, screen);
    const bar = document.querySelector('[data-bottom-bar]')?.getBoundingClientRect();
    setSide(
      menuSide({
        triggerTop: rect.top - top,
        triggerBottom: rect.bottom - top,
        menuHeight: list.current.offsetHeight + MENU_GAP_PX,
        viewportHeight: bottom - top,
        bottomReserve: bar && bar.height > 0 ? Math.max(0, bottom - bar.top) : 0,
      }),
    );
  }, [open, level]);

  useBackClose(open, () => onOpenChange(false));

  useEffect(() => {
    if (!open) return;
    const first = root.current?.querySelector<HTMLButtonElement>('[role^="menuitem"]');
    first?.focus();
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) onOpenChange(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open, onOpenChange]);

  // A level change moves the focus: to its first entry, or back to „Mehr …“.
  useEffect(() => {
    if (!open || focusNext.current === undefined) return;
    const id = focusNext.current;
    focusNext.current = undefined;
    const all = [
      ...(root.current?.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]') ?? []),
    ];
    (all.find((b) => b.dataset.entry === id) ?? all[0])?.focus();
  }, [open, level]);

  function enter(item: RowMenuItem) {
    focusNext.current = '';
    setLevel(item.id);
  }
  function back() {
    focusNext.current = level?.id;
    setLevel(undefined);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!open) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const id = (document.activeElement as HTMLElement | null)?.dataset.entry;
      const item = items.find((i) => i.id === id);
      if (e.key === 'ArrowRight' && !level && item?.items?.length) {
        e.preventDefault();
        enter(item);
      } else if (e.key === 'ArrowLeft' && level) {
        e.preventDefault();
        back();
      }
      return;
    }
    if (e.key === 'Escape') {
      e.stopPropagation();
      // On the second level Esc goes back one level first.
      if (level) return back();
      onOpenChange(false);
      button.current?.focus();
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const all = [
      ...(root.current?.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]') ?? []),
    ];
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    const next = (at + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length;
    all[next]?.focus();
  }

  let lastGroup: string | undefined;
  const entries: ReactNode[] = [];
  if (level)
    entries.push(
      <li key="back" role="none">
        <button
          type="button"
          role="menuitem"
          data-entry=""
          className={`${styles.item} ${styles.back}`}
          onClick={back}
        >
          <Icon name="chevronLeft" size={16} />
          <span className={styles.label}>{t.ui.rowMenuBack}</span>
        </button>
      </li>,
    );
  for (const item of level?.items ?? items) {
    if (item.group && item.group !== lastGroup) {
      entries.push(
        <li key={`g-${item.group}`} role="presentation" className={styles.group}>
          {item.group}
        </li>,
      );
    }
    lastGroup = item.group ?? lastGroup;
    entries.push(
      <li key={item.id} role="none">
        <button
          type="button"
          role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
          aria-checked={item.checked}
          aria-disabled={item.disabled || undefined}
          aria-keyshortcuts={item.shortcut}
          aria-haspopup={item.items?.length ? 'menu' : undefined}
          data-entry={item.id}
          className={`${styles.item} ${item.danger ? styles.danger : ''}`}
          onClick={() => {
            if (item.disabled) return;
            if (item.items?.length) return enter(item);
            onOpenChange(false);
            item.onSelect();
          }}
        >
          {item.label}
          {item.shortcut ? (
            <kbd className={styles.shortcut} aria-hidden="true">
              {item.shortcut}
            </kbd>
          ) : null}
          {item.checked ? <Icon name="check" size={16} /> : null}
          {item.items?.length ? <Icon name="chevronRight" size={16} /> : null}
        </button>
      </li>,
    );
  }

  return (
    <span className={styles.root} ref={root} onKeyDown={onKeyDown}>
      <IconButton
        ref={button}
        label={label || t.ui.rowMenu}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => onOpenChange(!open)}
      >
        <Icon name="more" size={18} />
      </IconButton>
      {open ? (
        <ul
          ref={list}
          role="menu"
          aria-label={label}
          className={`${styles.menu} ${side === 'up' ? styles.up : ''}`}
        >
          {entries}
        </ul>
      ) : null}
    </span>
  );
}
