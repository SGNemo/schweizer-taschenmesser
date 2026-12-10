import {
  Children,
  cloneElement,
  isValidElement,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useHeroControls } from '@/core/shell/heroContext';
import { t } from '@/strings';
import { useUiStore } from '@/stores/ui';
import { Button } from './Button';
import { Icon, type IconName } from './icons';
import { Logo } from './Logo';
import { useMediaQuery } from './useMediaQuery';
import styles from './Misc.module.css';

/** The phone's window (`PHONE_QUERY` in `./Patterns`, repeated here: Patterns must not be imported from this file). */
const PHONE = '(max-width: 899px)';

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info';
}) {
  return (
    <span className={[styles.badge, tone === 'neutral' ? '' : styles[tone]].join(' ')}>
      {children}
    </span>
  );
}

/** Loading placeholder with a soft shimmer (use instead of a spinner). Size it with CSS/props. */
export function Skeleton({
  width = '100%',
  height = '1rem',
  radius,
}: {
  width?: string | number;
  height?: string | number;
  radius?: string;
}) {
  return (
    <span
      className={styles.skeleton}
      style={{ width, height, borderRadius: radius }}
      aria-hidden="true"
    />
  );
}

/** Three skeleton bars for a list that is still loading. */
export function SkeletonRows({ count = 3 }: { count?: number }) {
  return (
    <div className={styles.skeletonRows} role="status" aria-label={t.ui.loading}>
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} height="2.5rem" radius="var(--radius-md)" />
      ))}
    </div>
  );
}

/**
 * The faded Nemo fish, one sentence and (as `children`) at most one button. A module with its own picture passes it as
 * `motif` (a 96 × 64 outline drawing, decoration only: it should be `aria-hidden`); the compact variant keeps the fish.
 */
export function EmptyState({
  title,
  compact,
  motif,
  testId,
  children,
}: {
  title: string;
  /** One-line variant for dashboard widgets and other small containers. */
  compact?: boolean;
  /** The module's own picture instead of the fish (not used by the compact variant). */
  motif?: ReactNode;
  testId?: string;
  children?: ReactNode;
}) {
  // One filled accent per screen (DESIGN-SPEC § 1.2): on the phone the plus in the bottom bar is that one, so a
  // filled button of the empty state steps back to `secondary` there. On the desktop the page does the reverse
  // (`PageAction variant="secondary"` while its empty state holds the filled step). Only inside the app shell:
  // a page without the bottom bar keeps its filled button.
  const inShell = !!useHeroControls();
  const phone = useMediaQuery(PHONE);
  const content =
    inShell && phone
      ? Children.map(children, (child) =>
          isValidElement<{ variant?: string }>(child) && child.props.variant === 'primary'
            ? cloneElement(child, { variant: 'secondary' })
            : child,
        )
      : children;
  return (
    <div
      className={compact ? `${styles.empty} ${styles.emptyCompact}` : styles.empty}
      // The overview marks a card whose body is this compact state (`home/masonry.ts`) by this attribute.
      data-empty={compact ? '' : undefined}
      data-testid={testId}
    >
      {motif && !compact ? (
        <span className={styles.emptyMotif}>{motif}</span>
      ) : (
        // `data-empty-mark`: a container may leave the fish out (the overview's widgets: one quiet line, no logo).
        <span className={styles.emptyMark} data-empty-mark="">
          <Logo mono size={compact ? 28 : 60} />
        </span>
      )}
      {compact ? (
        <p className={styles.emptyTitle}>{title}</p>
      ) : (
        <h2 className={styles.emptyTitle}>{title}</h2>
      )}
      {content}
    </div>
  );
}

/** Inline error: icon, one sentence, optional retry. Sync errors belong in the shell banner. */
/**
 * The shared error card (QA round 8, O2): one sentence on what did not work (`title`), one on what the person can do
 * (`hint`) and, with `onRetry`, the button "Erneut versuchen". Calm: a raised card in tokens, an icon and words – no red,
 * so colour is never the only sign. Polite (`role="status"`): it says what is missing, it does not interrupt. `children`
 * may add one quiet line (a link elsewhere); a module never builds its own error box.
 */
export function ErrorState({
  title,
  hint,
  onRetry,
  icon = 'cloudOff',
  testId,
  children,
}: {
  title: string;
  hint?: string;
  onRetry?: () => void;
  icon?: IconName;
  testId?: string;
  children?: ReactNode;
}) {
  return (
    <div className={styles.error} role="status" data-testid={testId}>
      <span className={styles.errorIcon} aria-hidden="true">
        <Icon name={icon} size={20} />
      </span>
      <div className={styles.errorBody}>
        <p className={styles.errorText}>{title}</p>
        {hint ? <p className={styles.errorHint}>{hint}</p> : null}
        {children}
      </div>
      {onRetry ? (
        <Button className={styles.errorRetry} onClick={onRetry}>
          {t.ui.retry}
        </Button>
      ) : null}
    </div>
  );
}

const TOAST_MS = 6000;
/** Air between a toast's top edge and the last control scrolled up above it. */
const TOAST_SPACE_GAP = 8;

/**
 * While a toast is shown, the room it takes at the viewport's foot (its height, its distance to the bottom edge and a
 * little air) as `--toast-space` on the root. The page's scroller grows its bottom padding and scroll padding by it
 * (layout/AppShell.module.css), so every control of the page can still be scrolled up out from under the toast and
 * focus or a search hit stops above it. Without a toast the property is gone (fallback 0px). Measured from layout
 * sizes, not the box on screen, so the rise animation does not count.
 */
function useToastSpace(el: HTMLElement | null, count: number) {
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (!el || count === 0) {
      root.style.removeProperty('--toast-space');
      return;
    }
    const measure = () => {
      const bottom = Number.parseFloat(getComputedStyle(el).bottom) || 0;
      const space = Math.ceil(el.offsetHeight + bottom + TOAST_SPACE_GAP);
      root.style.setProperty('--toast-space', `${space}px`);
    };
    measure();
    const seen = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    seen?.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      seen?.disconnect();
      window.removeEventListener('resize', measure);
      root.style.removeProperty('--toast-space');
    };
  }, [el, count]);
}

export function Toaster() {
  const toasts = useUiStore((s) => s.toasts);
  const dismiss = useUiStore((s) => s.dismissToast);
  // "Hinweise bleiben stehen" (focus aid): no clock at all; "Schließen" is then always there.
  const stay = useUiStore((s) => s.toastStay);
  // While the pointer or the keyboard focus is in a toast, no toast hides itself (A04, round 5).
  // The hold belongs to one toast: a toast that is replaced while held cannot report leaving, and
  // its id simply is no longer shown, so the next toast runs its clock again.
  const [pointer, setPointer] = useState<number | null>(null);
  const [focus, setFocus] = useState<number | null>(null);
  const held = stay || toasts.some((x) => x.id === pointer || x.id === focus);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  useToastSpace(box, toasts.length);

  // One timer per toast: a new toast never restarts the countdown of an older one. Holding clears
  // the clocks; letting go gives every toast the full time again.
  useEffect(() => {
    const running = timers.current;
    if (held) {
      running.forEach(clearTimeout);
      running.clear();
      return;
    }
    for (const x of toasts) {
      if (!running.has(x.id))
        running.set(
          x.id,
          setTimeout(() => dismiss(x.id), TOAST_MS),
        );
    }
    for (const [id, handle] of running) {
      if (!toasts.some((x) => x.id === id)) {
        clearTimeout(handle);
        running.delete(id);
      }
    }
  }, [toasts, dismiss, held]);
  useEffect(() => {
    const running = timers.current;
    return () => {
      running.forEach(clearTimeout);
      running.clear();
    };
  }, []);
  // A closed toast cannot report leaving any more: closing by hand lets go of the hold.
  const close = (id: number) => {
    setPointer(null);
    setFocus(null);
    dismiss(id);
  };

  return (
    <div ref={setBox} className={styles.toasts} role="status" aria-live="polite">
      {toasts.map((x) => (
        <div
          key={x.id}
          className={styles.toast}
          onPointerEnter={() => setPointer(x.id)}
          onPointerLeave={() => setPointer(null)}
          onFocus={() => setFocus(x.id)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocus(null);
          }}
        >
          {x.icon ? <Icon name={x.icon} size={18} /> : null}
          <span className={styles.toastText}>{x.message}</span>
          {x.lead ? (
            <button
              type="button"
              className={styles.toastAction}
              onClick={() => {
                x.lead?.run();
                close(x.id);
              }}
            >
              {x.lead.label}
            </button>
          ) : null}
          {x.action ? (
            <button
              type="button"
              className={styles.toastAction}
              onClick={() => {
                x.action?.run();
                close(x.id);
              }}
            >
              {x.action.label}
            </button>
          ) : null}
          {/* Without an action always; with one when toasts stay, so a staying toast can always be closed. */}
          {!x.action || stay ? (
            <button type="button" className={styles.toastAction} onClick={() => close(x.id)}>
              {t.actions.close}
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
}
