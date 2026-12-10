import { loadModuleStates, type ModuleStates } from '@/core/modules/activation';
import { availableManifests } from '@/core/modules/available';
import { preloadComponent } from '@/core/modules/lazy';
import type { AreaId, WidgetDef } from '@/core/modules/types';
import { useUiStore, type HomeViewChoice } from '@/stores/ui';
import { groupByArea, openSections, readSectionState } from './areaSections';
import {
  HOME_SCOPE,
  isCalmVisible,
  loadLayout,
  orderWidgets,
  widgetKey,
  withoutFolded,
  type HomeLayout,
} from './layout';
import { isWidgetVisible } from './maturity';
import { WIDE_QUERY } from './widePlace';

/**
 * The overview's widget code before the first way there from a module (QA 8, Z2). A start in a module mounts the
 * overview only when it is opened: its cards then asked for their code one after the other, and the grid stood empty
 * until the last of the first ones had it. The side bar loads it in idle time like the module pages
 * (`layout/navPreload.ts`, the overview link first): the code of every card the overview draws on its first page, all
 * at once (the browser fetches their files in parallel); the cards then render without suspending
 * (`core/modules/lazy.ts`). Nothing is bundled differently (`web/vite.config.ts`). At the start on the overview itself
 * the cards fetch their own code as they mount, beside the blocks' data (`Home.tsx`): loading every card's code there
 * too made the grid later at 4× (the parsing competes with the first cards).
 */

/** One card the overview can show, with what decides whether it is on the first page. */
export interface OverviewCard {
  key: string;
  area: AreaId | undefined;
  widget: Pick<WidgetDef, 'maturity' | 'component' | 'headAction'>;
}

export interface FirstPage {
  view: HomeViewChoice;
  showPreview: boolean;
  /** Narrower than `WIDE_QUERY`: only the first sections of „Ausführlich“ start open. */
  phone: boolean;
  /** The fold state of the sections on this device (`readSectionState`). */
  folds: Readonly<Record<string, boolean>>;
}

/**
 * The cards the overview draws on its first page, in the order it draws them – the same rules as `Home.tsx`: switched
 * on and listed (maturity), not hidden, in the saved order; „Kurz“ only its calm cards, „Ausführlich“ row 1 and the
 * open sections. A card that turns out not to be set up („Noch einzurichten“) is still in: its code is small, and
 * knowing that needs the card's own probe.
 */
export function firstPageCards<T extends OverviewCard>(
  cards: readonly T[],
  layout: HomeLayout,
  page: FirstPage,
): T[] {
  const listed = withoutFolded(
    cards.filter((c) =>
      isWidgetVisible(c.key, c.widget, { showPreview: page.showPreview, pinned: layout.pinned }),
    ),
  );
  const ordered = orderWidgets(listed, layout).filter((c) => !layout.hidden.includes(c.key));
  if (page.view === 'calm') {
    const available = ordered.map((c) => c.key);
    return ordered.filter((c) => isCalmVisible(c.key, layout, available));
  }
  const { front, sections } = groupByArea(ordered, (c) => c.area);
  const open = openSections(
    sections.map((s) => s.id),
    page.folds,
    page.phone,
  );
  return [...front, ...sections.flatMap((s) => (open[s.id] === false ? [] : s.entries))];
}

/** Every widget of the switched-on modules (modules without a widget of their own have no code to load). */
function cardsOf(states: ModuleStates): OverviewCard[] {
  return availableManifests().flatMap((m) =>
    states[m.id]
      ? m.widgets.map((w) => ({ key: widgetKey(m.id, w.id), area: m.area, widget: w }))
      : [],
  );
}

const noPreload = (): boolean =>
  // e2e hook (as in `router.tsx`, `layout/navPreload.ts`): tests of a loading state need code that is not there yet.
  typeof window !== 'undefined' &&
  Boolean((window as unknown as { __tmNoPreload?: boolean }).__tmNoPreload);

let firstPage: Promise<OverviewCard[]> | undefined;

/** The overview's first-page cards, read once per page load (module states, saved layout, view, folds). */
const firstPageOnce = (): Promise<OverviewCard[]> =>
  (firstPage ??= Promise.all([loadModuleStates(), loadLayout(HOME_SCOPE)])
    .then(([states, layout]) => {
      const ui = useUiStore.getState();
      return firstPageCards(cardsOf(states), layout, {
        view: ui.homeView,
        showPreview: ui.showPreview,
        phone: !window.matchMedia(WIDE_QUERY).matches,
        folds: readSectionState(),
      });
    })
    .catch(() => []));

/**
 * Starts loading the code of the overview's first page (with `first`, of its first cards only); a card whose code is
 * already loading is not asked again (`core/modules/lazy.ts`). Never fails: a file that cannot load is asked for again
 * by the card itself.
 */
export function preloadOverview(first?: number): Promise<unknown> {
  if (noPreload()) return Promise.resolve();
  return firstPageOnce().then((cards) =>
    Promise.all(
      cards
        .slice(0, first)
        .flatMap((c) => [
          preloadComponent(c.widget.component),
          ...(c.widget.headAction ? [preloadComponent(c.widget.headAction)] : []),
        ]),
    ),
  );
}

/** Tests: forget the started preload. */
export function resetOverviewPreload(): void {
  firstPage = undefined;
}
