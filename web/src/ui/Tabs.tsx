import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { motionReduced } from '@/core/shell/topbarCollapse';
import { t } from '@/strings';
import { Dialog } from './Dialog';
import { PHONE_QUERY } from './Patterns';
import { useMediaQuery } from './useMediaQuery';
import { useOverflowMark } from './useOverflowMark';
import styles from './Tabs.module.css';

export interface TabItem {
  /** Stable key; also the id passed to `onSelect`. */
  id: string;
  label: string;
  active: boolean;
  /** Route to navigate to (renders a link); without it the tab calls `onSelect`. */
  to?: string;
  /** A quiet dot after the label: the view holds something (never a count). `name` then says what in words. */
  mark?: boolean;
  /** The accessible name when it says more than the label („Noch offen: Dinge von Mo, Di“). */
  name?: string;
}

interface TabsByItems {
  label: string;
  items: readonly TabItem[];
  onSelect?: (id: string) => void;
  // One shape or the other, never a mix.
  value?: never;
  options?: never;
  onChange?: never;
}
/** The shape of `Segmented` (`value`, `options`, `onChange`), so a view switch moves over without a rewrite. */
interface TabsByValue<T extends string> {
  label: string;
  value: T;
  options: readonly { value: T; label: string; mark?: boolean; name?: string }[];
  onChange: (value: T) => void;
  items?: never;
  onSelect?: never;
}

/**
 * Phone (QA 7 HD4): which tabs stand in the row. All of them when they fit (`null`); else the first ones that fit
 * beside „Weitere ▾“, and the open one always (it takes the place of the last that would fit). Widths in px, `gap` between
 * two entries, `room` the row's width. Returns the indexes shown, in their order.
 */
export function foldTabs(
  widths: readonly number[],
  more: number,
  gap: number,
  room: number,
  active: number,
): number[] | null {
  const all = widths.reduce((s, w) => s + w, 0) + gap * Math.max(0, widths.length - 1);
  if (all <= room + 0.5) return null;
  let left = room - more - (active >= 0 ? widths[active]! + gap : 0);
  const shown: number[] = [];
  for (let i = 0; i < widths.length; i++) {
    if (i === active) continue;
    const w = widths[i]! + gap;
    if (w > left + 0.5) break;
    left -= w;
    shown.push(i);
  }
  if (active >= 0) shown.push(active);
  return shown.sort((a, b) => a - b);
}

/**
 * Underline tabs: the one navigation between the views of a page (Identity 4.0; an area's modules, the tabs of
 * finance, month/week of a calendar). A `Segmented` is a filter inside a view, never the switch between views.
 * Two ways to call it: `items` (links or buttons with `active`) or the shape of `Segmented` (`value`, `options`,
 * `onChange`).
 *
 * Phone (QA 7 HD4): the row never scrolls sideways. Tabs that fit stand side by side; else the first ones that fit
 * and „Weitere ▾“, which opens a sheet with the rest; the open tab is always in the row.
 */
export function Tabs<T extends string = string>(props: TabsByItems | TabsByValue<T>) {
  const { label } = props;
  const items: readonly TabItem[] =
    props.options !== undefined
      ? props.options.map((o) => ({
          id: o.value,
          label: o.label,
          active: o.value === props.value,
          ...(o.mark ? { mark: true } : {}),
          ...(o.name ? { name: o.name } : {}),
        }))
      : props.items;
  const onSelect = (id: string) =>
    props.options !== undefined ? props.onChange(id as T) : props.onSelect?.(id);
  const nav = useRef<HTMLElement>(null);
  const activeId = items.find((i) => i.active)?.id;
  // A row that scrolls sideways (phone) keeps the active tab in view; no animation with less motion.
  useEffect(() => {
    const el = nav.current;
    const tab = el?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!el || !tab || el.scrollWidth <= el.clientWidth) return;
    const a = el.getBoundingClientRect();
    const b = tab.getBoundingClientRect();
    const left = Math.max(0, el.scrollLeft + b.left - a.left - (el.clientWidth - b.width) / 2);
    el.scrollTo({ left, behavior: motionReduced() ? 'auto' : 'smooth' });
  }, [activeId]);
  const labels = items.map((i) => i.label).join('|');
  // The edge fade of the phone's row is drawn only while the row overflows (`Tabs.module.css`).
  useOverflowMark(nav, labels);
  const phone = useMediaQuery(PHONE_QUERY);
  const measure = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState<number[] | null>(null);
  const [sheet, setSheet] = useState(false);
  const activeIndex = items.findIndex((i) => i.active);
  // Phone: measure every tab once in a hidden copy of the row and fold what does not fit; again when the row resizes.
  useLayoutEffect(() => {
    const el = nav.current;
    const copy = measure.current;
    if (!phone || !el || !copy) {
      setShown(null);
      return;
    }
    const fit = () => {
      const boxes = Array.from(copy.children).map((c) => c.getBoundingClientRect().width);
      const more = boxes.pop() ?? 0;
      const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
      const next = foldTabs(boxes, more, gap, el.clientWidth, activeIndex);
      setShown((cur) => (String(cur) === String(next) ? cur : next));
    };
    fit();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [phone, labels, activeIndex]);
  const tab = (i: TabItem, inSheet = false) =>
    i.to ? (
      <Link
        key={i.id}
        to={i.to}
        className={inSheet ? styles.sheetEntry : styles.tab}
        aria-current={i.active ? 'page' : undefined}
        aria-label={i.name}
        onClick={inSheet ? () => setSheet(false) : undefined}
      >
        {i.label}
        {i.mark ? <span className={styles.mark} aria-hidden="true" /> : null}
      </Link>
    ) : (
      <button
        key={i.id}
        type="button"
        className={inSheet ? styles.sheetEntry : styles.tab}
        aria-current={i.active ? 'page' : undefined}
        aria-label={i.name}
        onClick={() => {
          if (inSheet) setSheet(false);
          onSelect(i.id);
        }}
      >
        {i.label}
        {i.mark ? <span className={styles.mark} aria-hidden="true" /> : null}
      </button>
    );
  const rest = shown ? items.filter((_, n) => !shown.includes(n)) : [];
  return (
    <nav
      ref={nav}
      aria-label={label}
      className={styles.tabs}
      data-folded={shown ? 'true' : undefined}
    >
      {shown
        ? items.filter((_, n) => shown.includes(n)).map((i) => tab(i))
        : items.map((i) => tab(i))}
      {rest.length > 0 ? (
        <button
          type="button"
          className={styles.tab}
          aria-haspopup="dialog"
          aria-expanded={sheet}
          data-testid="tabs-more"
          onClick={() => setSheet(true)}
        >
          {t.nav.overflow}
          <span className={styles.chevron} aria-hidden="true" />
        </button>
      ) : null}
      {phone ? (
        // The hidden copy the row is measured by: every tab, then „Weitere ▾“ (never read, never reached).
        <span ref={measure} className={styles.measure} aria-hidden="true">
          {items.map((i) => (
            <span key={i.id} className={styles.tab}>
              {i.label}
              {i.mark ? <span className={styles.mark} /> : null}
            </span>
          ))}
          <span className={styles.tab}>
            {t.nav.overflow}
            <span className={styles.chevron} />
          </span>
        </span>
      ) : null}
      {rest.length > 0 ? (
        <Dialog open={sheet} onClose={() => setSheet(false)} title={t.nav.moreViews}>
          <div className={styles.sheetList}>{rest.map((i) => tab(i, true))}</div>
        </Dialog>
      ) : null}
    </nav>
  );
}
