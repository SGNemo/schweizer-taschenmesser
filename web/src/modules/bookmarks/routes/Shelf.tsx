import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { Icon, IconButton, useMediaQuery, useOverflowMark } from '@/ui';
import { tBookmarks } from '@/strings.bookmarks';
import styles from './bookmarks.module.css';

/** A mouse and no touch screen at all (the frame's own query, design-rules "Touch"): only then the shelf has ‹ ›. */
export const MOUSE_QUERY = '(pointer: fine) and (not (any-pointer: coarse))';

interface Edges {
  overflow: boolean;
  start: boolean;
  end: boolean;
}

/** Where each card starts and ends in the shelf's scrolled content (px from the content's left edge). */
function cardSpans(el: HTMLElement): { start: number; end: number }[] {
  const box = el.getBoundingClientRect();
  return [...el.children].map((c) => {
    const r = c.getBoundingClientRect();
    const start = r.left - box.left + el.scrollLeft;
    return { start, end: start + r.width };
  });
}

/**
 * One shelf of the pinboard (M1; QA 8 M10): a sideways row of cards that shows its edge. `useOverflowMark` marks the
 * row while it overflows; this component adds what the hook does not know – where the row stands – so the fade at the
 * right edge goes once the last card is in view (`data-end`), and with a mouse two quiet buttons ‹ › page through it
 * in the group's heading row. On a touch screen the cut card and the fade show the way. Motion is the style sheet's
 * `scroll-behavior` (off with reduced motion); the cards stay reachable with Tab and the arrow keys without the buttons.
 */
export function Shelf({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLUListElement>(null);
  useOverflowMark(ref, label);
  const mouse = useMediaQuery(MOUSE_QUERY);
  const [edges, setEdges] = useState<Edges>({ overflow: false, start: true, end: true });
  const backRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  // A button that gets disabled while it has focus would drop it to <body>: hand it to the other button.
  const handOver = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    handOver.current?.focus();
    handOver.current = null;
  }, [edges]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => {
      const max = el.scrollWidth - el.clientWidth;
      const next = { overflow: max > 1, start: el.scrollLeft <= 1, end: el.scrollLeft >= max - 1 };
      const active = document.activeElement;
      if (next.end && active === nextRef.current) handOver.current = backRef.current;
      if (next.start && active === backRef.current) handOver.current = nextRef.current;
      setEdges((e) =>
        e.overflow === next.overflow && e.start === next.start && e.end === next.end ? e : next,
      );
    };
    read();
    el.addEventListener('scroll', read, { passive: true });
    // The hook writes `data-overflow` on every size or content change: read the edges then too.
    const mo = typeof MutationObserver === 'undefined' ? null : new MutationObserver(read);
    mo?.observe(el, { attributes: true, attributeFilter: ['data-overflow'] });
    return () => {
      el.removeEventListener('scroll', read);
      mo?.disconnect();
    };
  }, []);

  /** Pages by at most the visible width and stops at a card's start, so the card cut at the edge comes whole. */
  const page = useCallback((dir: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    const left = el.scrollLeft;
    const right = left + el.clientWidth;
    const spans = cardSpans(el);
    const target =
      dir === 1
        ? Math.min(spans.find((s) => s.end > right + 1)?.start ?? right, right)
        : (spans.find((s) => s.start >= left - el.clientWidth - 1)?.start ?? 0);
    el.scrollBy({ left: Math.max(0, target) - left });
  }, []);

  /** ← / → on a card's title go to the neighbouring card's title (the browser scrolls it into view). */
  const onKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const from = e.target as HTMLElement;
    if (!from.matches('[data-card-title]')) return;
    const li = from.closest('li');
    const to = (
      e.key === 'ArrowRight' ? li?.nextElementSibling : li?.previousElementSibling
    )?.querySelector<HTMLElement>('[data-card-title]');
    if (!to) return;
    e.preventDefault();
    to.focus();
  };

  return (
    <div className={styles.shelfBox}>
      {mouse && edges.overflow ? (
        <div className={styles.shelfNav} data-testid="shelf-nav">
          <IconButton
            ref={backRef}
            label={tBookmarks.shelfBack(label)}
            disabled={edges.start}
            onClick={() => page(-1)}
          >
            <Icon name="chevronLeft" size={18} />
          </IconButton>
          <IconButton
            ref={nextRef}
            label={tBookmarks.shelfNext(label)}
            disabled={edges.end}
            onClick={() => page(1)}
          >
            <Icon name="chevronRight" size={18} />
          </IconButton>
        </div>
      ) : null}
      <ul
        ref={ref}
        className={styles.shelf}
        aria-label={label}
        data-end={edges.end}
        data-testid="shelf"
        onKeyDown={onKeyDown}
      >
        {children}
      </ul>
    </div>
  );
}
