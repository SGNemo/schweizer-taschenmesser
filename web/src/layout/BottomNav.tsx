import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { areaOfPath, areaTarget, isUnder, type NavTree } from '@/core/modules/areas';
import { availableManifests } from '@/core/modules/available';
import { usePageActionStore } from '@/core/shell/pageAction';
import { motionReduced } from '@/core/shell/topbarCollapse';
import { t } from '@/strings';
import { useUiStore } from '@/stores/ui';
import { Icon, PHONE_QUERY, useMediaQuery } from '@/ui';
import { quickAddTypeForPath } from './quickAddType';
import styles from './BottomNav.module.css';

/** Areas shown in the bottom bar, one on each side of the plus; the rest lives in the "Mehr" sheet. */
export const BOTTOM_AREA_SLOTS = 2;

export interface PlusTarget {
  /** The text under the plus. */
  label: string;
  /** The accessible name; it always contains `label` (WCAG 2.5.3, label in name). */
  name: string;
  kind: 'page' | 'module' | 'capture';
  disabled: boolean;
  run: () => void;
}

/**
 * Modules whose page action adds something without a noun of its own (the planner takes a sentence: "Steuer 2 Std
 * bis Do"): the plus is named after the module, "Neu: Planer", not "Neu: Ding" (QA round 8, N4).
 */
const PLUS_NAMED_AFTER_MODULE: ReadonlySet<string> = new Set(['planner']);

/**
 * What the plus in the middle of the bottom bar does here (Identity 4.0, rule 4: one entry point per screen). On a
 * module page it is the module's action: the one the page declared (`PageAction`), else the module's first
 * `quickAdd` entry (named after the module: "Neu: ToDos"); everywhere else, also on a module page that adds nothing
 * (weather, music, the password vault), the quick capture, as the top bar's "Neu" is on the desktop. A fixed name per
 * context.
 */
export function usePlusTarget(): PlusTarget {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const action = usePageActionStore((s) => s.action);
  const setQuickAddOpen = useUiStore((s) => s.setQuickAddOpen);
  const manifest = availableManifests().find(
    (m) => pathname === `/${m.id}` || pathname.startsWith(`/${m.id}/`),
  );
  if (manifest && action)
    return {
      label: t.nav.create,
      // The name starts with the visible "Neu:" (WCAG 2.5.3, axe label-content-name-mismatch) and says what is added.
      name: action.name?.startsWith(`${t.nav.create}:`)
        ? action.name
        : t.nav.plusModule(PLUS_NAMED_AFTER_MODULE.has(manifest.id) ? manifest.name : action.short),
      kind: 'page',
      disabled: action.disabled,
      run: action.run,
    };
  const quick = manifest?.contributions?.quickAdd?.[0];
  if (manifest && quick)
    return {
      label: t.nav.create,
      // The module's name, not the entry's label: those are written for a list ("Zeit starten") and may not be nouns.
      name: t.nav.plusModule(manifest.name),
      kind: 'module',
      disabled: false,
      run: () => void navigate(quick.to),
    };
  return {
    label: t.nav.create,
    name: t.nav.plusCapture,
    kind: 'capture',
    disabled: false,
    run: () => setQuickAddOpen(true, quickAddTypeForPath(pathname)),
  };
}

/** Paths that live under "Mehr" without an area of their own (`MoreSheet`): the library and the settings. */
export const MORE_PATHS = ['/library', '/settings'];

/**
 * Whether the current page is reached through "Mehr" (M8 follow-up of 0b-8): a module of an area beyond the bar's
 * slots, the library or the settings. Then "Mehr" shows the place, in the area's colour when there is one.
 */
export function moreHolds(tree: NavTree, pathname: string): { active: boolean; area?: string } {
  const area = areaOfPath(tree, pathname);
  if (area) {
    const inBar = tree.areas.slice(0, BOTTOM_AREA_SLOTS).some((a) => a.id === area.id);
    return inBar ? { active: false } : { active: true, area: area.id };
  }
  return { active: MORE_PATHS.some((p) => isUnder(pathname, p)) };
}

/** How far the phone's page must be scrolled before „Nach oben“ is offered: two screen heights (QA 8 M9). */
export const TO_TOP_SCREENS = 2;
/** Scroll steps smaller than this keep the last direction (a finger's jitter shows and hides nothing). */
const TO_TOP_JITTER = 4;

/**
 * Whether „Nach oben“ is shown after the page scrolled from `prevY` to `y` (QA 8 M9): it appears only while the
 * person scrolls back up on a page scrolled more than two screen heights, stays while they keep going up, and goes as
 * soon as they scroll down again or are at the top. A step within the jitter keeps the last state.
 */
export function nextToTopShown(s: {
  shown: boolean;
  y: number;
  prevY: number;
  viewport: number;
}): boolean {
  if (s.y <= 0) return false;
  if (s.y > s.prevY + TO_TOP_JITTER) return false;
  if (s.y < s.prevY - TO_TOP_JITTER) return s.shown || s.y > TO_TOP_SCREENS * s.viewport;
  return s.shown;
}

/** The phone's page offset: the page scrolls in the document there (`AppShell.module.css`). */
const pageY = () => document.scrollingElement?.scrollTop ?? window.scrollY;

/**
 * Back to the start of the page (QA 8 M9): a glide, or a jump with less motion; the keyboard focus goes to the start
 * of the content (`#main`, where it also lands after a navigation), so the next Tab and the screen reader go on there.
 */
export function scrollPageToTop(): void {
  window.scrollTo({ top: 0, behavior: motionReduced() ? 'auto' : 'smooth' });
  document.getElementById('main')?.focus({ preventScroll: true });
}

/**
 * „Nach oben“ above the phone's bottom bar (QA 8 M9), for every page there: long pages (library, documents, ToDos)
 * had no way back up. Quiet: text and a chevron, no accent, there only while scrolling back up far down the page
 * (`nextToTopShown`). It gives way to a toast (which stands where it would), a new page hides it, and on the desktop
 * it is never there.
 */
function ToTop() {
  const phone = useMediaQuery(PHONE_QUERY);
  const toast = useUiStore((s) => s.toasts.length > 0);
  const { pathname } = useLocation();
  const [shown, setShown] = useState(false);
  // `jumping`: after a tap the glide up must not bring it back until the top is reached.
  const state = useRef({ shown: false, prevY: 0, jumping: false });
  const [route, setRoute] = useState(pathname);
  if (route !== pathname) {
    setRoute(pathname);
    setShown(false);
  }
  useLayoutEffect(() => {
    state.current = { shown: false, prevY: pageY(), jumping: false };
  }, [pathname]);
  useEffect(() => {
    if (!phone) return;
    const onScroll = () => {
      const s = state.current;
      const y = pageY();
      if (s.jumping && (y <= 0 || y > s.prevY + TO_TOP_JITTER)) s.jumping = false;
      const next =
        !s.jumping &&
        nextToTopShown({ shown: s.shown, y, prevY: s.prevY, viewport: window.innerHeight });
      s.prevY = y;
      if (next !== s.shown) {
        s.shown = next;
        setShown(next);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [phone]);
  if (!phone || !shown || toast) return null;
  const jump = () => {
    state.current.shown = false;
    state.current.jumping = true;
    setShown(false);
    scrollPageToTop();
  };
  return (
    <button type="button" className={styles.toTop} onClick={jump} data-testid="to-top">
      <Icon name="chevronUp" size={18} />
      <span>{t.nav.toTop}</span>
    </button>
  );
}

/** Phone: Übersicht · area 1 · plus · area 2 · Mehr (DESIGN-SPEC § 2). The plus is the screen's one filled action. */
export function BottomNav({ tree, onMore }: { tree: NavTree; onMore: () => void }) {
  const { pathname } = useLocation();
  const activeArea = areaOfPath(tree, pathname)?.id;
  const plus = usePlusTarget();
  const more = moreHolds(tree, pathname);
  const areas = tree.areas.slice(0, BOTTOM_AREA_SLOTS).map((a) => ({
    key: a.id,
    to: a.to,
    label: a.label,
    icon: a.icon,
    active: activeArea === a.id,
    area: a.id as string | undefined,
    // Where the entry leads (the area's home or its last module), read at tap time.
    target: () => areaTarget(a),
  }));
  const home = {
    key: 'home',
    to: '/',
    label: t.nav.home,
    icon: 'home' as const,
    active: pathname === '/',
    area: undefined as string | undefined,
    target: () => '/',
  };
  // QA 8 M9: a tap on the entry of the page one is on, far down that page, goes back to its start instead of
  // opening the same place again; at the top, or where the entry leads elsewhere (the planner from the ToDos), and
  // for a new-tab click, it does what it did before.
  const toStart = (i: { active: boolean; target: () => string }) => (e: MouseEvent) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (!i.active || pageY() <= 0 || i.target() !== pathname) return;
    e.preventDefault();
    scrollPageToTop();
  };
  const link = (i: typeof home | (typeof areas)[number]) => (
    <Link
      key={i.key}
      to={i.to}
      className={styles.link}
      data-area={i.area}
      aria-current={i.active ? 'page' : undefined}
      onClick={toStart(i)}
    >
      <Icon name={i.icon} />
      <span className={styles.label}>{i.label}</span>
    </Link>
  );
  return (
    <>
      <nav aria-label={t.nav.main} className={styles.bottom} data-bottom-bar>
        {link(home)}
        {areas.slice(0, 1).map(link)}
        <button
          type="button"
          className={`${styles.link} ${styles.add}`}
          aria-label={plus.name}
          disabled={plus.disabled}
          onClick={plus.run}
          data-plus={plus.kind}
          data-testid="bottom-plus"
        >
          <span className={styles.plus} aria-hidden="true">
            <Icon name="plus" size={22} />
          </span>
          <span className={styles.label}>{plus.label}</span>
        </button>
        {areas.slice(1).map(link)}
        {/* A button that opens the sheet, not the page itself: `aria-current="true"` ("the current one of this set"). */}
        <button
          type="button"
          className={styles.link}
          onClick={onMore}
          data-area={more.area}
          aria-current={more.active ? 'true' : undefined}
          data-testid="bottom-more"
        >
          <Icon name="more" />
          <span className={styles.label}>{t.nav.more}</span>
        </button>
      </nav>
      <ToTop />
    </>
  );
}
