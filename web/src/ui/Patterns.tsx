/** Small layout building blocks shared by the module pages (headers, filters, lists, forms). */
import {
  Children,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { t } from '@/strings';
import { useSubmitOnce } from '@/core/forms/submitOnce';
import { useHeroControls, useHeroTargets } from '@/core/shell/heroContext';
import { usePageAction } from '@/core/shell/pageAction';
import { isTypingTarget } from '@/core/keyboard/typing';
import { Button } from './Button';
import { Checkbox } from './Fields';
import { Icon } from './icons';
import { ListSurface } from './ListSurface';
import { ReadableText } from './ReadableText';
import { RowMenu, type RowMenuItem } from './RowMenu';
import { useSwipeRow } from './useSwipeRow';
import { useMediaQuery } from './useMediaQuery';
import { useOverflowMark } from './useOverflowMark';
import { usePageWidthAtLeast } from './pageWidth';
import styles from './Patterns.module.css';

/** `views` = the switch between the sub-views of the page: `Tabs` (Identity 4.0). `Segmented` is for filters only. */
/**
 * The page title (h1). Inside a module page it renders into the title row of the module head (`layout/AreaFrame`),
 * anywhere else where it is called. Pages that lay out their own header use this instead of a bare `<h1>`.
 */
export function PageTitle({ title, spacer = false }: { title: string; spacer?: boolean }) {
  const hero = useHeroTargets();
  const controls = useHeroControls();
  // The frame's eyebrow reads the title from here, never from the DOM.
  useEffect(() => {
    controls?.setTitle(title);
    return () => controls?.setTitle(undefined);
  }, [controls, title]);
  const heading = <h1>{title}</h1>;
  if (!hero) return heading;
  return (
    <>
      {/* The title left its flex row (a header with actions): this keeps the actions where they were, on the right. */}
      {spacer ? <span className={styles.titleSpacer} aria-hidden="true" /> : null}
      {hero.title ? createPortal(heading, hero.title) : null}
    </>
  );
}

/**
 * The header actions with their last two kept as one group (U34): the primary action and the "⋯" menu after it wrap
 * together on a phone, so the menu never stands alone in a row of its own. Callers pass the primary action and the
 * "⋯" menu as the last two direct children. The tree is the same for any number of children, so the primary
 * button never remounts when the menu appears or goes (focus returns to it after a dialog).
 */
function headerActions(children: ReactNode): ReactNode {
  const items = Children.toArray(children);
  return (
    <>
      {items.slice(0, -2)}
      <span className={styles.headerGroup}>{items.slice(-2)}</span>
    </>
  );
}

/** Below this the shell is the phone layout: bottom bar with the plus, no action in the head (same as the CSS). */
export const PHONE_QUERY = '(max-width: 899px)';

/**
 * The one action of a module page (Identity 4.0, rule 4), a child of `PageHeader`: on the desktop the one filled
 * button in the head's title row; on the phone it renders nothing and is the plus in the bottom bar instead, which
 * shows `short` (the thing it adds, a noun) and is named "<short> eintragen". Outside a shell (dialogs, tests) it is
 * the button where it is called. `variant="secondary"` while an empty state owns the filled button of the view.
 */
export function PageAction({
  short,
  plusName,
  onClick,
  disabled,
  variant = 'primary',
  'aria-label': ariaLabel,
  title,
  testId,
  children,
}: {
  short: string;
  /** The plus's name instead of "<short> eintragen", for things one creates to write in ("Neue Liste"); contains `short`. */
  plusName?: string;
  onClick: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'secondary';
  'aria-label'?: string;
  /** Tooltip on the desktop button, e.g. its keyboard shortcut ("Neue Seite (Alt+N)"). */
  title?: string;
  testId?: string;
  children: ReactNode;
}) {
  const inShell = !!useHeroControls();
  const phone = useMediaQuery(PHONE_QUERY);
  usePageAction({ short, name: plusName, onClick, disabled }, inShell);
  if (inShell && phone) return null;
  return (
    <Button
      variant={variant}
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      title={title}
      data-testid={testId}
      data-page-action
    >
      {children}
    </Button>
  );
}

/**
 * Title, views and actions of a page. Inside the module frame (Identity 4.0) the title is the h1 of the head's title
 * row, `views` (the `Tabs` of the page) lie at the head's lower edge, and the actions (`children`, with the one
 * `PageAction`) sit in the title row on the desktop; on the phone the head has no action, so what is left of them
 * stays as a row in the page. Without a shell everything renders in place.
 */
export function PageHeader({
  title,
  views,
  besideContent = false,
  besideViews = false,
  children,
}: {
  title: string;
  views?: ReactNode;
  /**
   * Phone only: what is left of the actions (the "⋯" menu) takes no row of its own but sits at the right edge of the
   * page's first row, so the content starts right under the head (Identity 4.0, rule 5: content from y ≤ 220 px).
   * For pages whose first row is short and starts at the left (a month switch, a group heading, one line of text).
   */
  besideContent?: boolean;
  /**
   * Phone only: the "⋯" menu lies at the end of the views' row, for pages with few views whose content starts with a
   * full-width stage (the menu can lie beside no first row there). The tabs fold into „Weitere“ before they reach it.
   */
  besideViews?: boolean;
  children?: ReactNode;
}) {
  const hero = useHeroTargets();
  const phone = useMediaQuery(PHONE_QUERY);
  if (hero) {
    const inHead = !phone;
    return (
      <>
        <PageTitle title={title} />
        {views && hero.tabs ? createPortal(views, hero.tabs) : null}
        {children && inHead ? (hero.actions ? createPortal(children, hero.actions) : null) : null}
        {children && !inHead && besideViews && views && hero.tabs
          ? createPortal(
              <div className={styles.besideViews} data-beside-views>
                {headerActions(children)}
              </div>,
              hero.tabs,
            )
          : null}
        {children && !inHead && !besideViews ? (
          <div
            className={styles.header}
            data-in-head="true"
            data-beside-content={besideContent ? 'true' : undefined}
          >
            <div className={styles.headerEnd}>{headerActions(children)}</div>
          </div>
        ) : null}
      </>
    );
  }
  return (
    <div className={styles.header}>
      <PageTitle title={title} />
      {views ? <div className={styles.headerViews}>{views}</div> : null}
      {children ? headerActions(children) : null}
    </div>
  );
}

export function Toolbar({ children }: { children: ReactNode }) {
  return <div className={styles.toolbar}>{children}</div>;
}

/** A filter inside a view (period, status, sort). The views of a page are `Tabs`, never a `Segmented` (Identity 4.0). */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  touch = false,
}: {
  label: string;
  value: T;
  /** `testId`: a hook for the end-to-end tests on that option's button. */
  options: readonly { value: T; label: string; testId?: string }[];
  onChange: (value: T) => void;
  /** A switch that is the page's own control (the overview's view): every option is a full 44 px target. */
  touch?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const labels = options.map((o) => o.label).join('|');
  // The edge fade of the phone's row is drawn only while the row overflows (`.segment[data-overflow]`).
  useOverflowMark(box, labels);
  return (
    <div
      ref={box}
      className={touch ? `${styles.segment} ${styles.segmentTouch}` : styles.segment}
      role="group"
      aria-label={label}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          data-testid={o.testId}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Stat({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return (
    <div className={styles.stat}>
      <span className={styles.statLabel}>{label}</span>
      <span className={styles.statValue} data-testid={testId}>
        {value}
      </span>
    </div>
  );
}

/** Two or three form fields side by side. */
export function Split({ children }: { children: ReactNode }) {
  return <div className={styles.split}>{children}</div>;
}

/** Moves the focus to the form's first field with an error, unless the person is in such a field already. */
function focusFirstError(form: HTMLFormElement): void {
  if (!form.isConnected || document.activeElement?.matches('[aria-invalid="true"]')) return;
  form
    .querySelector<HTMLElement>(
      'input[aria-invalid="true"], textarea[aria-invalid="true"], select[aria-invalid="true"]',
    )
    ?.focus();
}

/**
 * An editor form. When `onSubmit` returns a promise, submits are ignored until it has settled (no double save):
 * pass the save function itself (`onSubmit={save}`), never `() => void save()` (`modules/editorSubmit.test.ts`).
 * An empty required field says so in its own error line (the fields of `./Fields`), not in the browser's bubble.
 * A save that stops at a field's `error` puts the focus into the first such field, like the native check does.
 * `id` lets a button outside the form submit it (`<Button type="submit" form={id}>` in a dialog's footer).
 */
export function Form({
  children,
  onSubmit,
  id,
}: {
  children: ReactNode;
  onSubmit: () => void | Promise<unknown>;
  id?: string;
}) {
  const submit = useSubmitOnce(onSubmit);
  return (
    <form
      id={id}
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        // A frame later the error a refused save has set is drawn.
        void Promise.resolve(submit()).then(() =>
          requestAnimationFrame(() => focusFirstError(form)),
        );
      }}
    >
      {children}
    </form>
  );
}

/**
 * Footer of an editor form: `start` (e.g. delete) on the left, `children` (cancel/save) on the right. In a dialog on
 * the phone it is the fixed foot of the sheet: it stays at the lower edge while the fields scroll.
 */
export function FormActions({ start, children }: { start?: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.formActions} data-form-actions="">
      {start ?? <span />}
      <span className={styles.formActionsEnd}>{children}</span>
    </div>
  );
}

/**
 * The one list pattern. `layout="list"` (default) lays flat rows on one `ListSurface` (a raised tone, hairlines
 * between the rows); `layout="grid"` turns the same rows into tiles once the page is wide enough (Links, tools).
 */
export function ItemList({
  children,
  label,
  layout = 'list',
}: {
  children: ReactNode;
  label?: string;
  layout?: 'list' | 'grid';
}) {
  if (layout === 'grid')
    return (
      <ul className={`${styles.list} ${styles.grid}`} aria-label={label}>
        {children}
      </ul>
    );
  return (
    <ListSurface className={`${styles.list} ${styles.rows}`} label={label}>
      {children}
    </ListSurface>
  );
}

/** Keyboard focus (`:focus-visible`); an engine without the selector counts every focus. */
function focusVisible(el: HTMLElement): boolean {
  try {
    return el.matches(':focus-visible');
  } catch {
    return true;
  }
}

/** Meta that reads like a sentence (a note excerpt, a description) gets the reading aid; short facts ("Fällig am …") do not. */
function isTeaser(meta: string): boolean {
  return meta.split(/\s+/).length >= 5;
}

/** The first enabled menu entry with the id `delete`, on the top level or one level down. */
function findDeleteItem(menu: RowMenuItem[] | undefined): RowMenuItem | undefined {
  for (const item of menu ?? []) {
    if (item.id === 'delete' && !item.disabled && !item.items) return item;
  }
  for (const item of menu ?? []) {
    const found = item.disabled
      ? undefined
      : item.items?.find((sub) => sub.id === 'delete' && !sub.disabled);
    if (found) return found;
  }
  return undefined;
}

/**
 * Runs a row's delete from the keyboard and keeps the place: the next visible row (or the previous one at the end) gets
 * the focus, unless the delete moved the focus elsewhere itself (a confirm dialog).
 */
function deleteRowKeepingFocus(row: HTMLElement, run: () => void): void {
  const rows = [...document.querySelectorAll<HTMLElement>('main [data-row]')].filter(
    (el) => !el.closest('[hidden]') && getComputedStyle(el).display !== 'none',
  );
  const own = row.querySelector<HTMLElement>('[data-row]');
  const at = own ? rows.indexOf(own) : -1;
  const neighbour = at < 0 ? undefined : (rows[at + 1] ?? rows[at - 1]);
  run();
  if (!neighbour) return;
  requestAnimationFrame(() => {
    const active = document.activeElement;
    const kept = !active || active === document.body || row.contains(active);
    if (kept && neighbour.isConnected) neighbour.focus();
  });
}

/**
 * A row: optional selection box and `lead`, a main button (title + meta lines, opens the editor),
 * trailing `end` content and `actions` that appear on hover/focus. `data-row` marks the main
 * element for keyboard navigation; put `data-row-edit` / `data-row-tick` on an element inside
 * the row to give the E and Space shortcuts something to press.
 */
/**
 * The title edited in the row (`ItemRow` `onRename`): Enter or leaving the field saves, Esc discards. An empty or
 * unchanged text saves nothing. No animation: the field takes the title's place in the same line.
 */
function RowRenameField({
  value,
  label,
  onDone,
}: {
  value: string;
  label: string;
  onDone: (next: string | null) => void;
}) {
  const done = useRef(false);
  const field = useRef<HTMLInputElement>(null);
  // The person asked for the field (F2 / double click): it takes the focus at once, its text selected.
  useLayoutEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, []);
  const finish = (next: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(next);
  };
  return (
    <div className={`${styles.main} ${styles.static}`}>
      <input
        className={styles.renameInput}
        aria-label={label}
        ref={field}
        defaultValue={value}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault();
            finish(e.currentTarget.value);
          } else if (e.key === 'Escape') {
            // The row's Esc only: never also a dialog's or the page's Esc.
            e.preventDefault();
            e.stopPropagation();
            finish(null);
          }
        }}
        onBlur={(e) => finish(e.currentTarget.value)}
      />
    </div>
  );
}

export function ItemRow({
  title,
  titleFull,
  meta,
  onOpen,
  href,
  link,
  lead,
  end,
  endAtEdge = false,
  actions,
  menu,
  menuLabel,
  selectable,
  selectName,
  selected,
  current,
  onSelectChange,
  done,
  tone,
  onSwipeRight,
  swipeRightLabel,
  onSwipeLeft,
  swipeLeftLabel,
  onDelete,
  onRename,
  renameValue,
  renameLabel,
  renameOnDoubleClick = true,
  className,
  signatureBlock,
  controls = 'hover',
  weight,
  recessed,
  below,
  rowKey,
  disclosure,
  children,
}: {
  title: ReactNode;
  /**
   * The title is a disclosure button instead of a link (planner hub 2, package 4a): `aria-expanded`, `aria-controls`;
   * its name is what it shows (title and meta, WCAG 2.5.3) followed by `hint` for the screen reader only (COPY X1:
   * „. Aufklappen“ / „. Zuklappen“). The open row shows a 16 px chevron after the title; a closed one shows it on the
   * desktop under the mouse and keyboard focus only – otherwise it is not in the DOM. The click is still `onOpen`.
   */
  disclosure?: { open: boolean; controls: string; hint: string };
  /** A stable key of the thing on the row (`data-row-key`), for a page that brings a row into view by its key. */
  rowKey?: string;
  /** Wrap a long title in full instead of ending it in "…" after two lines (lists the user reads and ticks). */
  titleFull?: boolean;
  meta?: ReactNode;
  onOpen?: () => void;
  /** An external address: the main element is a link (new tab, `noreferrer noopener`) instead of a button; `onOpen` is then unused. */
  href?: string;
  /**
   * An address inside the app (planner day room, COPY R13): the main element is a router link instead of a button; its
   * name is what it shows followed by `hint` for the screen reader only. `onOpen` and `href` are then unused.
   */
  link?: { to: string; hint: string };
  lead?: ReactNode;
  end?: ReactNode;
  /**
   * `end` is plain text (an amount) and stands at the row's edge while the row's "⋯" is hidden; on hover and focus it
   * makes room. Only for an `end` without controls: a button must not move under the pointer.
   */
  endAtEdge?: boolean;
  /** Row actions (icon buttons); shown on hover/focus, always on devices without hover. */
  actions?: ReactNode;
  /** Overflow menu ("⋯"); also opens on right-click and long press. Entries are shortcuts: each one stays reachable in the edit dialog. */
  menu?: RowMenuItem[];
  menuLabel?: string;
  /** Shows a checkbox on the left; `onSelectChange` also reports a Shift-click for ranges. */
  selectable?: boolean;
  /** The plain name of the row for its selection box, when `title` is not plain text (a button, a link). */
  selectName?: string;
  selected?: boolean;
  /**
   * Master–detail: this row's entry is the one shown in the detail panel (`aria-current` on the row's button; a
   * sunken tone and a heavier title, no accent).
   */
  current?: boolean;
  onSelectChange?: (selected: boolean, extend: boolean) => void;
  /** Done entries are struck through and quiet. */
  done?: boolean;
  /** Urgency stripe at the left edge (overdue = danger, today = accent). Always pair it with text or a badge in the row. */
  tone?: 'overdue' | 'today';
  /** Touch swipes (phone): right = done/paid, left = move/snooze; the labels name the revealed action. */
  onSwipeRight?: () => void;
  swipeRightLabel?: string;
  onSwipeLeft?: () => void;
  swipeLeftLabel?: string;
  /**
   * The row's delete for the `Delete` key on the focused row (the same action as the menu's „Löschen“, undoable). Without
   * it the key picks the menu entry with the id `delete` (top level or one level down); with neither the key does nothing.
   */
  onDelete?: () => void;
  /**
   * Edit the title in the row (shorter paths, package 2): F2 on the focused row or a double click on it turns the title
   * into a text field; Enter saves, Esc discards. Called with the trimmed new text only when it is not empty and
   * differs; wrap the write in `changeWithUndo`. The menu's „Bearbeiten“ and the E key stay the full editor.
   */
  onRename?: (next: string) => void;
  /** The text to edit when it is not the plain `title` (finance: the payee). */
  renameValue?: string;
  /** The text field's name for the screen reader; default „Titel bearbeiten“. */
  renameLabel?: string;
  /** `false` where a click on the row already does something that a second click would undo (lists: tick); F2 stays. */
  renameOnDoubleClick?: boolean;
  className?: string;
  /**
   * Marks the row as one of the framed signature blocks (`data-signature-block`). Every value is listed in
   * `web/scripts/baselines/signature-blocks.json`; the stimulus budget counts them per page (docs/howto/ci.md).
   */
  signatureBlock?: string;
  /**
   * `always`: the row's actions and its "⋯" stay in sight at rest (a list whose rows are worked through one by one);
   * the default shows them on hover and focus, and always on devices without hover.
   */
  controls?: 'hover' | 'always';
  /** `next`: the row to do first, its title in the strong weight (words, no colour). */
  weight?: 'next';
  /** A fixed block inside a list (an appointment in a day): a sunken tone, no hairline, never the hover tone. */
  recessed?: boolean;
  /**
   * A line under the title and meta (a row's links as chips): in the DOM after the main element and before `end`
   * and the menu, so the reading and tab order is title → line → ⋯. `children` come after the whole row instead.
   */
  below?: ReactNode;
  children?: ReactNode;
}) {
  // A closed disclosure peeks its chevron while the mouse is on it or the keyboard focus (desktop only).
  const [peek, setPeek] = useState(false);
  const chevron = disclosure && (disclosure.open || peek);
  const body = (
    <>
      <span
        className={titleFull ? `${styles.title} ${styles.titleFull}` : styles.title}
        title={typeof title === 'string' ? title : undefined}
      >
        {typeof title === 'string' ? <ReadableText text={title} kind="list" /> : title}
        {chevron ? (
          <span className={styles.chevron} aria-hidden="true" data-row-chevron="">
            <Icon name="chevronDown" size={16} />
          </span>
        ) : null}
      </span>
      {meta ? (
        <span className={styles.muted} title={typeof meta === 'string' ? meta : undefined}>
          {typeof meta === 'string' && isTeaser(meta) ? (
            <ReadableText text={meta} kind="list" />
          ) : (
            meta
          )}
        </span>
      ) : null}
      {disclosure ? <span className="sr-only">{disclosure.hint}</span> : null}
    </>
  );
  const [renaming, setRenaming] = useState(false);
  const renameText = renameValue ?? (typeof title === 'string' ? title : undefined);
  const canRename = !!onRename && renameText !== undefined;
  const swipe = useSwipeRow(renaming ? {} : { onSwipeRight, onSwipeLeft });
  const [menuOpen, setMenuOpen] = useState(false);
  const belowRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const deleteAction = onDelete ?? findDeleteItem(menu)?.onSelect;
  const startRename = canRename ? () => setRenaming(true) : undefined;
  const endRename = (next: string | null) => {
    setRenaming(false);
    const text = next?.trim();
    if (text && text !== renameText) onRename?.(text);
    // Back to the row, so J/K, Delete and F2 go on from here.
    requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active && active !== document.body && !rowRef.current?.contains(active)) return;
      rowRef.current?.querySelector<HTMLElement>('[data-row]')?.focus();
    });
  };
  const onRowKeyDown =
    deleteAction || startRename
      ? (e: ReactKeyboardEvent<HTMLDivElement>) => {
          if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
          if (e.key !== 'Delete' && e.key !== 'F2') return;
          if (e.repeat || e.defaultPrevented || menuOpen || isTypingTarget(e.target)) return;
          if (belowRef.current?.contains(e.target as Node)) return;
          if (e.key === 'F2') {
            if (!startRename) return;
            e.preventDefault();
            startRename();
            return;
          }
          if (!deleteAction) return;
          e.preventDefault();
          deleteRowKeepingFocus(e.currentTarget, deleteAction);
        }
      : undefined;
  const onDoubleClick =
    startRename && renameOnDoubleClick
      ? (e: { preventDefault: () => void }) => {
          e.preventDefault();
          startRename();
        }
      : undefined;
  const main = renaming ? (
    <RowRenameField
      value={renameText ?? ''}
      label={renameLabel ?? t.ui.renameRow}
      onDone={endRename}
    />
  ) : link ? (
    // Never the browser's own link drag: a page may lift the row itself (the planner's drag onto a day).
    <Link className={styles.main} data-row to={link.to} draggable={false}>
      {body}
      <span className="sr-only">{link.hint}</span>
    </Link>
  ) : href ? (
    <a className={styles.main} data-row href={href} target="_blank" rel="noreferrer noopener">
      {body}
    </a>
  ) : onOpen ? (
    <button
      type="button"
      className={styles.main}
      data-row
      aria-current={current ? 'true' : undefined}
      {...(disclosure
        ? {
            'aria-expanded': disclosure.open,
            'aria-controls': disclosure.controls,
            onPointerEnter: (e: { pointerType: string }) => {
              if (e.pointerType === 'mouse') setPeek(true);
            },
            onPointerLeave: () => setPeek(false),
            onFocus: (e: { currentTarget: HTMLElement }) => {
              if (focusVisible(e.currentTarget)) setPeek(true);
            },
            onBlur: () => setPeek(false),
          }
        : {})}
      // The second click of a double click is the rename's, not a second open.
      onClick={(e) => {
        if (onDoubleClick && e.detail > 1) return;
        onOpen();
      }}
      onDoubleClick={onDoubleClick}
    >
      {body}
    </button>
  ) : (
    <div
      className={`${styles.main} ${styles.static}`}
      data-row
      tabIndex={-1}
      onDoubleClick={onDoubleClick}
    >
      {body}
    </div>
  );
  return (
    <li
      onContextMenu={
        menu?.length
          ? (e) => {
              e.preventDefault();
              setMenuOpen(true);
            }
          : undefined
      }
      data-tone={tone}
      data-row-key={rowKey}
      data-row-rename={canRename && !renaming ? '' : undefined}
      data-expanded={disclosure?.open ? '' : undefined}
      data-signature-block={signatureBlock}
      className={[
        styles.item,
        swipe.enabled ? styles.swipeable : '',
        selected ? styles.selected : '',
        current ? styles.current : '',
        done ? styles.done : '',
        weight === 'next' ? styles.next : '',
        recessed ? styles.recessed : '',
        className ?? '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {swipe.enabled && swipe.dx !== 0 ? (
        <div
          className={`${styles.reveal} ${swipe.dx > 0 ? styles.revealRight : styles.revealLeft}`}
          aria-hidden="true"
        >
          {swipe.dx > 0 ? swipeRightLabel : swipeLeftLabel}
        </div>
      ) : null}
      <div
        ref={rowRef}
        className={styles.row}
        style={swipe.style}
        {...swipe.bind}
        onKeyDown={onRowKeyDown}
      >
        {selectable ? (
          <Checkbox
            label={
              typeof title === 'string'
                ? t.ui.selectRowNamed(title)
                : selectName
                  ? t.ui.selectRowNamed(selectName)
                  : t.ui.selectRow
            }
            labelHidden
            checked={!!selected}
            onChange={() => undefined}
            onClick={(e) => onSelectChange?.(!selected, e.shiftKey)}
          />
        ) : null}
        {lead}
        {below ? (
          <div className={styles.stack}>
            {main}
            <div className={styles.below} ref={belowRef}>
              {below}
            </div>
          </div>
        ) : (
          main
        )}
        {endAtEdge && end ? <div className={styles.endAtEdge}>{end}</div> : end}
        {actions || menu?.length ? (
          <div
            className={`${styles.actions} ${menuOpen ? styles.actionsOpen : ''} ${controls === 'always' ? styles.actionsAlways : ''}`}
            data-row-actions
          >
            {actions}
            {menu?.length ? (
              <RowMenu
                label={menuLabel ?? t.ui.rowMenu}
                items={menu}
                open={menuOpen}
                onOpenChange={setMenuOpen}
              />
            ) : null}
          </div>
        ) : null}
      </div>
      {children}
    </li>
  );
}

/** Window width from which a page can afford a side panel when it is not inside a page container (dialogs, tests). */
export const SPLIT_QUERY = '(min-width: 1200px)';

/**
 * Page width (rem) from which master–detail opens its panel: the main column keeps about 32 rem next to a 22 rem aside. At the 16 px
 * root that is 896 px of page, so a 1280 px window with the full sidebar still gets the panel, a 1200 px one does not.
 */
export const SPLIT_PAGE_REM = 56;

/**
 * True while the page is wide enough for a `SplitView` panel. Inside a page container it follows the room the page really has
 * (`SPLIT_PAGE_REM`; the sidebar, the rail and a narrow window all count); with an explicit `query`, or outside a page container,
 * it follows the window (`SPLIT_QUERY`).
 */
export function useSplitView(query?: string): boolean {
  const viewport = useMediaQuery(query ?? SPLIT_QUERY);
  const page = usePageWidthAtLeast(SPLIT_PAGE_REM);
  return query === undefined && page !== undefined ? page : viewport;
}

const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

/**
 * Main content plus a side panel. With `enabled` false only the main content shows, so the
 * panel is a structural decision (never merely hidden, never a duplicate in the DOM).
 *
 * Focus (0b-8): the main content keeps its elements when the panel opens or closes (the wrappers stay and only lose
 * their layout, `display: contents`), so the row that opened the panel keeps the focus. When the panel closes while
 * the focus is in it, the focus goes back to where it last was in the main content (else the current row, else the
 * first focusable element there) instead of falling to the page.
 */
export function SplitView({
  children,
  aside,
  asideLabel,
  enabled,
  flow = false,
}: {
  children: ReactNode;
  aside: ReactNode;
  asideLabel: string;
  enabled: boolean;
  /**
   * The panel is a list read together with the page (finance "Monat"): it takes its own height and scrolls with the
   * page instead of in its own box cut at the main column's height.
   */
  flow?: boolean;
}) {
  const mainRef = useRef<HTMLDivElement>(null);
  const lastInMain = useRef<HTMLElement | null>(null);
  const inAside = useRef(false);
  const wasEnabled = useRef(enabled);
  useLayoutEffect(() => {
    const was = wasEnabled.current;
    wasEnabled.current = enabled;
    if (enabled || !was) return;
    const lost = inAside.current;
    inAside.current = false;
    const active = document.activeElement;
    if (!lost || (active !== null && active !== document.body)) return;
    const main = mainRef.current;
    if (!main) return;
    // The wrapper itself is `display: contents` now and takes no focus: fall back to the current row, else the first
    // focusable element of the main content (an entry deleted from the panel leaves no row behind).
    const last = lastInMain.current;
    const target = last?.isConnected
      ? last
      : (main.querySelector<HTMLElement>('[aria-current="true"], [aria-current="page"]') ??
        main.querySelector<HTMLElement>(FOCUSABLE));
    target?.focus({ preventScroll: true });
  }, [enabled]);
  return (
    <div className={enabled ? styles.splitView : styles.splitOff}>
      <div
        ref={mainRef}
        className={enabled ? styles.splitMain : styles.splitOff}
        onFocusCapture={(e) => {
          inAside.current = false;
          if (e.target instanceof HTMLElement) lastInMain.current = e.target;
        }}
      >
        {children}
      </div>
      {enabled ? (
        <aside
          className={styles.splitAside}
          aria-label={asideLabel}
          onFocusCapture={() => {
            inAside.current = true;
          }}
        >
          {/* Absolutely positioned so the panel never makes the row taller than the main content (unless `flow`). */}
          <div className={flow ? undefined : styles.splitAsideInner}>{aside}</div>
        </aside>
      ) : null}
    </div>
  );
}

export function Chip({
  label,
  name,
  icon,
  selected,
  lockedBy,
  onClick,
  focusFirst,
}: {
  label: string;
  /** The accessible name where the label alone says too little ("3" → „Farbe 3“); contains the label. */
  name?: string;
  /** A small glyph or colour dot before the label. */
  icon?: ReactNode;
  selected?: boolean;
  /** The id of the line that says why this chip cannot change right now: it stays in the tab order, a click does nothing. */
  lockedBy?: string;
  onClick?: () => void;
  /** In a dialog: this chip takes the focus on open (`data-autofocus`). */
  focusFirst?: boolean;
}) {
  return onClick ? (
    <button
      type="button"
      className={styles.chip}
      aria-label={name}
      aria-pressed={selected}
      aria-disabled={lockedBy ? true : undefined}
      aria-describedby={lockedBy}
      onClick={lockedBy ? undefined : onClick}
      data-autofocus={focusFirst ? '' : undefined}
    >
      {icon}
      {label}
    </button>
  ) : (
    <span className={styles.chip}>
      {icon}
      {label}
    </span>
  );
}

export function Chips({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <div className={styles.chips} role={label ? 'group' : undefined} aria-label={label}>
      {children}
    </div>
  );
}

export function Progress({
  value,
  max,
  label,
  over,
  tone,
  scale,
  outline,
  valueText,
  thin,
  minFill,
}: {
  value: number;
  max: number;
  label: string;
  /**
   * 0–1: the least share drawn for a value above zero, so a trace (0.1 MB of a large quota) never looks like an empty
   * track. Only the drawing: the announced value stays the real one.
   */
  minFill?: number;
  /** 4 px instead of 8 px: a quiet bar in a list row (the card "Geld"). */
  thin?: boolean;
  /**
   * The value exceeds the maximum. `true` paints the bar in the danger colour; `'hatch'` keeps the bar's own hue and
   * draws it hatched (an overrun that is a fact, not an alarm – the text beside the bar says it in words).
   */
  over?: boolean | 'hatch';
  /** Colours the bar for a level (warning / danger) when it is not an overrun. */
  tone?: 'warning' | 'danger';
  /** 0–1: the track's length as a share of the room it has (bars of one group on a common scale). */
  scale?: number;
  /** Draws the track's outline, for a track on a surface of nearly its own tone (non-text contrast). */
  outline?: boolean;
  /** What the bar says in words (`aria-valuetext`), where the percentage alone means little. */
  valueText?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div
      className={[
        styles.progress,
        outline ? styles.progressOutline : '',
        thin ? styles.progressThin : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={
        scale === undefined
          ? undefined
          : { width: `${Math.round(Math.min(1, Math.max(0, scale)) * 100)}%` }
      }
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-valuetext={valueText}
    >
      <div
        className={[
          styles.progressBar,
          over === true || tone === 'danger' ? styles.progressOver : '',
          over === 'hatch' ? styles.progressHatch : '',
          tone === 'warning' ? styles.progressWarn : '',
        ].join(' ')}
        style={{
          transform: `scaleX(${value > 0 && minFill ? Math.max(minFill, pct / 100) : pct / 100})`,
        }}
      />
    </div>
  );
}

export const patternStyles = styles;
