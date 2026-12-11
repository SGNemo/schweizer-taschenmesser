// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import type { NavTree } from '@/core/modules/areas';
import { t } from '@/strings';
import { useUiStore } from '@/stores/ui';
import { AreaFrame } from './AreaFrame';
import { usePageActionStore } from '@/core/shell/pageAction';
import { BottomNav, BOTTOM_AREA_SLOTS, moreHolds } from './BottomNav';
import { MoreSheet } from './MoreSheet';
import { Sidebar } from './Sidebar';
import type * as NavPreload from './navPreload';

// The side bar's preload (QA round 8, Z4) is watched, not run: jsdom would import the real pages.
const preload = vi.hoisted(() => ({ paths: [] as string[], idle: [] as string[][] }));
vi.mock('./navPreload', async (importOriginal) => ({
  ...(await importOriginal<typeof NavPreload>()),
  preloadPath: (p: string) => {
    preload.paths.push(p);
    return Promise.resolve();
  },
  preloadPathsWhenIdle: (paths: readonly string[]) => {
    preload.idle.push([...paths]);
    return () => undefined;
  },
}));

const tree: NavTree = {
  favourites: [{ to: '/todos', label: 'ToDos', icon: 'checklist', moduleId: 'todos' }],
  areas: [
    {
      id: 'plan',
      label: 'Planen',
      icon: 'calendar',
      to: '/planen',
      items: [
        { to: '/calendar', label: 'Kalender', icon: 'calendar', moduleId: 'calendar' },
        { to: '/todos', label: 'ToDos', icon: 'checklist', moduleId: 'todos' },
      ],
    },
    {
      id: 'money',
      label: 'Geld',
      icon: 'wallet',
      to: '/geld',
      items: [{ to: '/finance', label: 'Finanzen', icon: 'wallet', moduleId: 'finance' }],
    },
  ],
};

beforeEach(async () => {
  preload.paths = [];
  preload.idle = [];
  await db.table('_settings').clear();
  useUiStore.setState({ closedAreas: [], openAreas: [], sidebar: 'wide' });
});

describe('sidebar', () => {
  it('shows the favourites as a bar of named chips, then the areas with their modules; the pin marks favourites', () => {
    render(
      <MemoryRouter initialEntries={['/calendar']}>
        <Sidebar tree={tree} rail={false} canExpand />
      </MemoryRouter>,
    );
    const nav = screen.getByRole('navigation', { name: t.nav.main });
    expect(within(nav).getByRole('heading', { name: t.nav.favourites })).toBeVisible();
    // A favourite is a chip with icon and name under it (QA 7, E5) and a row in its area; the pin sits on the row.
    const chip = within(nav).getAllByRole('link', { name: 'ToDos' })[0]!;
    expect(chip).toHaveAttribute('title', 'ToDos');
    expect(chip).toHaveTextContent('ToDos');
    const pins = within(nav).getAllByRole('button', { name: t.nav.removeFavourite('ToDos') });
    expect(pins).toHaveLength(1);
    expect(pins[0]).toHaveAttribute('aria-pressed', 'true');
    expect(
      within(nav).getByRole('button', { name: t.nav.addFavourite('Kalender') }),
    ).toHaveAttribute('aria-pressed', 'false');
    // No stars any more.
    expect(nav.querySelector('[data-icon="star"], svg.star')).toBeNull();
    expect(within(nav).getAllByRole('link', { name: 'Kalender' })[0]).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('the navigation list scrolls in an overlay area, the footer stays below it', () => {
    render(
      <MemoryRouter initialEntries={['/calendar']}>
        <Sidebar tree={tree} rail={false} canExpand />
      </MemoryRouter>,
    );
    const nav = screen.getByRole('navigation', { name: t.nav.main });
    expect(within(nav).getByTestId('overlay-scroll')).toBeVisible();
    // Bibliothek, Einstellungen and Einklappen are outside the scrolled area.
    expect(within(nav).queryByRole('link', { name: t.nav.settings })).toBeNull();
    expect(screen.getByRole('link', { name: t.nav.settings })).toBeVisible();
    expect(screen.getByRole('button', { name: t.nav.collapseSidebar })).toBeVisible();
  });

  it('folds an area and remembers it', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/finance']}>
        <Sidebar tree={tree} rail={false} canExpand />
      </MemoryRouter>,
    );
    await user.click(screen.getByRole('button', { name: t.nav.toggleArea('Geld') }));
    expect(screen.queryByRole('link', { name: 'Finanzen' })).toBeNull();
    expect(useUiStore.getState().closedAreas).toEqual(['money']);
  });

  it('F06: only the area of the open page is unfolded by default; a hand-opened area stays open', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/calendar']}>
        <Sidebar tree={tree} rail={false} canExpand />
      </MemoryRouter>,
    );
    expect(screen.getAllByRole('link', { name: 'Kalender' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: 'Finanzen' })).toBeNull();
    const geld = screen.getByRole('button', { name: t.nav.toggleArea('Geld') });
    expect(geld).toHaveAttribute('aria-expanded', 'false');
    await user.click(geld);
    expect(screen.getByRole('link', { name: 'Finanzen' })).toBeVisible();
    expect(useUiStore.getState().openAreas).toEqual(['money']);
    expect(JSON.parse(localStorage.getItem('tm-nav-open')!)).toEqual(['money']);
  });

  it('the rail links the areas by name and can expand', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/finance']}>
        <Sidebar tree={tree} rail canExpand />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Geld' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Planen' })).toHaveAttribute('href', '/planen');
    // Collapsed: icons only. The name is the accessible name, and the tooltip is drawn from it in CSS (also on keyboard
    // focus), so there is no `title` that would show a second, native tooltip; no visible label takes width.
    for (const name of ['Planen', 'Geld', t.nav.home, t.nav.library, t.nav.settings]) {
      const link = screen.getByRole('link', { name });
      expect(link).toHaveAttribute('aria-label', name);
      expect(link).not.toHaveAttribute('title');
      // The word of the wide form stays in the element (one tree for both forms), hidden.
      for (const span of link.querySelectorAll('span')) expect(span).not.toBeVisible();
    }
    // The brand is the app icon tile; it fills the home link, whose box sets the size.
    const tile = screen.getByRole('link', { name: t.nav.homeAria }).querySelector('svg')!;
    expect(tile).toHaveAttribute('viewBox', '0 0 512 512');
    expect(tile).toHaveAttribute('width', '100%');
    expect(tile).toHaveAttribute('height', '100%');
    await user.click(screen.getByRole('button', { name: t.nav.expandSidebar }));
    expect(useUiStore.getState().sidebar).toBe('wide');
  });

  it('folding and unfolding keeps one tree: the same toggle and footer elements, the focus stays on the toggle', async () => {
    const user = userEvent.setup();
    useUiStore.getState().setSidebar('wide');
    function Live() {
      const rail = useUiStore((s) => s.sidebar) === 'narrow';
      return <Sidebar tree={tree} rail={rail} canExpand />;
    }
    render(
      <MemoryRouter initialEntries={['/finance']}>
        <Live />
      </MemoryRouter>,
    );
    const toggle = screen.getByRole('button', { name: t.nav.collapseSidebar });
    const library = screen.getByRole('link', { name: t.nav.library });
    const wideNav = screen.getByRole('navigation', { name: t.nav.main });
    await user.click(toggle);
    expect(useUiStore.getState().sidebar).toBe('narrow');
    expect(screen.getByRole('button', { name: t.nav.expandSidebar })).toBe(toggle);
    expect(toggle).toHaveFocus();
    expect(screen.getByRole('link', { name: t.nav.library })).toBe(library);
    // The wide sidebar's list is kept, hidden; the rail's is the one in the accessibility tree.
    expect(wideNav).toBeInTheDocument();
    expect(wideNav).not.toBeVisible();
    expect(screen.getAllByRole('navigation', { name: t.nav.main })).toHaveLength(1);
    await user.click(toggle);
    expect(screen.getByRole('button', { name: t.nav.collapseSidebar })).toBe(toggle);
    expect(screen.getByRole('navigation', { name: t.nav.main })).toBe(wideNav);
    expect(toggle).toHaveFocus();
  });

  it('Escape hides the name of the focused rail icon until the focus moves on (WCAG 1.4.13)', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/finance']}>
        <Sidebar tree={tree} rail canExpand />
      </MemoryRouter>,
    );
    const geld = screen.getByRole('link', { name: 'Geld' });
    geld.focus();
    await user.keyboard('{Escape}');
    expect(geld).toHaveAttribute('data-tip-off');
    expect(geld).toHaveFocus();
    await user.tab();
    expect(geld).not.toHaveAttribute('data-tip-off');
  });

  it('loads the overview cards and the page code of every module in idle time, and the one under the pointer, the focus or the finger at once', () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/calendar']}>
        <Sidebar tree={tree} rail={false} canExpand />
      </MemoryRouter>,
    );
    expect(preload.idle).toEqual([['/', '/todos', '/calendar', '/finance']]);
    const nav = screen.getByRole('navigation', { name: t.nav.main });
    fireEvent.pointerOver(within(nav).getByRole('link', { name: 'Kalender' }));
    fireEvent.focus(within(nav).getAllByRole('link', { name: 'ToDos' })[0]!);
    fireEvent.pointerDown(within(nav).getByRole('link', { name: 'Kalender' }));
    expect(preload.paths).toEqual(['/calendar', '/todos', '/calendar']);
    unmount();
    // The rail's area icon: the module the area opens.
    preload.paths = [];
    render(
      <MemoryRouter initialEntries={['/calendar']}>
        <Sidebar tree={tree} rail canExpand />
      </MemoryRouter>,
    );
    fireEvent.pointerOver(screen.getByRole('link', { name: 'Geld' }));
    expect(preload.paths).toEqual(['/finance']);
  });

  it('a rail forced by the viewport offers no expand button', () => {
    render(
      <MemoryRouter>
        <Sidebar tree={tree} rail canExpand={false} />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('button', { name: t.nav.expandSidebar })).toBeNull();
  });
});

describe('bottom navigation', () => {
  it('has Übersicht, the first two areas around the plus, and Mehr (Identity 4.0)', () => {
    render(
      <MemoryRouter initialEntries={['/finance']}>
        <BottomNav tree={tree} onMore={() => undefined} />
      </MemoryRouter>,
    );
    const nav = screen.getByRole('navigation', { name: t.nav.main });
    expect(BOTTOM_AREA_SLOTS).toBe(2);
    expect(
      within(nav)
        .getAllByRole('link')
        .map((l) => l.textContent),
    ).toEqual([t.nav.home, 'Planen', 'Geld']);
    // Five targets in this order: Übersicht · area 1 · plus · area 2 · Mehr.
    expect(Array.from(nav.children).map((c) => c.textContent)).toEqual([
      t.nav.home,
      'Planen',
      t.nav.create,
      'Geld',
      t.nav.more,
    ]);
    expect(within(nav).getByRole('button', { name: t.nav.more })).toBeVisible();
    expect(within(nav).getByRole('link', { name: 'Geld' })).toHaveAttribute('aria-current', 'page');
  });

  it('a third area is not in the bar (it lives under Mehr)', () => {
    const three: NavTree = {
      ...tree,
      areas: [
        ...tree.areas,
        { id: 'household', label: 'Haushalt', icon: 'cart', to: '/haushalt', items: [] },
      ],
    };
    render(
      <MemoryRouter initialEntries={['/']}>
        <BottomNav tree={three} onMore={() => undefined} />
      </MemoryRouter>,
    );
    const nav = screen.getByRole('navigation', { name: t.nav.main });
    expect(within(nav).queryByRole('link', { name: 'Haushalt' })).toBeNull();
  });

  it('Mehr shows the place of a page behind it: a further area in its colour, library and settings in ink (M8)', () => {
    const three: NavTree = {
      ...tree,
      areas: [
        ...tree.areas,
        {
          id: 'household',
          label: 'Haushalt',
          icon: 'cart',
          to: '/haushalt',
          items: [{ to: '/lists', label: 'Listen', icon: 'checklist', moduleId: 'lists' }],
        },
      ],
    };
    expect(moreHolds(three, '/lists/abc')).toEqual({ active: true, area: 'household' });
    expect(moreHolds(three, '/settings/sync')).toEqual({ active: true });
    expect(moreHolds(three, '/library')).toEqual({ active: true });
    expect(moreHolds(three, '/finance')).toEqual({ active: false });
    expect(moreHolds(three, '/')).toEqual({ active: false });
    expect(moreHolds(three, '/settingsx')).toEqual({ active: false });
    const view = render(
      <MemoryRouter initialEntries={['/lists']}>
        <BottomNav tree={three} onMore={() => undefined} />
      </MemoryRouter>,
    );
    const nav = screen.getByRole('navigation', { name: t.nav.main });
    const more = within(nav).getByRole('button', { name: t.nav.more });
    expect(more).toHaveAttribute('aria-current', 'true');
    expect(more).toHaveAttribute('data-area', 'household');
    // One place at a time: no link of the bar is current.
    expect(nav.querySelectorAll('a[aria-current]')).toHaveLength(0);
    view.unmount();
    render(
      <MemoryRouter initialEntries={['/finance']}>
        <BottomNav tree={three} onMore={() => undefined} />
      </MemoryRouter>,
    );
    const more2 = screen.getByRole('button', { name: t.nav.more });
    expect(more2).not.toHaveAttribute('aria-current');
    expect(more2).not.toHaveAttribute('data-area');
  });

  it('the Mehr sheet marks the current place too', () => {
    const household = {
      id: 'household' as const,
      label: 'Haushalt',
      icon: 'cart' as const,
      to: '/haushalt',
      items: [{ to: '/lists', label: 'Listen', icon: 'checklist' as const, moduleId: 'lists' }],
    };
    render(
      <MemoryRouter initialEntries={['/lists/1']}>
        <MoreSheet open onClose={() => undefined} areas={[household]} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Haushalt' })).toHaveAttribute(
      'aria-current',
      'location',
    );
    expect(screen.getByRole('link', { name: t.nav.settings })).not.toHaveAttribute('aria-current');
  });

  it('the Mehr sheet starts with „Suchen“, which opens the search (QA 7 HD5)', () => {
    useUiStore.setState({ paletteOpen: false });
    let closed = 0;
    render(
      <MemoryRouter>
        <MoreSheet open onClose={() => closed++} areas={[]} />
      </MemoryRouter>,
    );
    const first = within(screen.getByRole('list')).getAllByRole('listitem')[0]!;
    const search = within(first).getByRole('button', { name: t.actions.search });
    fireEvent.click(search);
    expect(useUiStore.getState().paletteOpen).toBe(true);
    expect(closed).toBe(1);
  });

  it('the plus has one fixed name per context, and the name contains the visible text (WCAG 2.5.3)', async () => {
    const user = userEvent.setup();
    const plusOn = (path: string) => {
      const view = render(
        <MemoryRouter initialEntries={[path]}>
          <BottomNav tree={tree} onMore={() => undefined} />
        </MemoryRouter>,
      );
      const plus = screen.getByTestId('bottom-plus');
      const out = {
        visible: plus.textContent ?? '',
        name: plus.getAttribute('aria-label') ?? '',
        kind: plus.getAttribute('data-plus'),
        plus,
        view,
      };
      expect(out.name, path).toContain(out.visible);
      expect(out.visible, path).not.toBe('');
      return out;
    };
    // Overview: the quick capture.
    useUiStore.setState({ quickAddOpen: false });
    const home = plusOn('/');
    expect(home).toMatchObject({
      visible: t.nav.create,
      name: t.nav.plusCapture,
      kind: 'capture',
    });
    await user.click(home.plus);
    expect(useUiStore.getState().quickAddOpen).toBe(true);
    useUiStore.setState({ quickAddOpen: false });
    home.view.unmount();
    // A module page whose page declared its action: always "Neu", named after the thing it adds.
    let ran = 0;
    usePageActionStore.getState().set({ short: 'Buchung', disabled: false, run: () => ran++ });
    const finance = plusOn('/finance');
    expect(finance).toMatchObject({
      visible: t.nav.create,
      name: t.nav.plusModule('Buchung'),
      kind: 'page',
    });
    await user.click(finance.plus);
    expect(ran).toBe(1);
    expect(useUiStore.getState().quickAddOpen).toBe(false);
    finance.view.unmount();
    // A declared action that cannot run now: the plus is disabled, not a second way into the capture.
    usePageActionStore.getState().set({ short: 'Buchung', disabled: true, run: () => ran++ });
    const blocked = plusOn('/finance');
    expect(blocked.plus).toBeDisabled();
    blocked.view.unmount();
    usePageActionStore.getState().set(undefined);
    // A module page without a declared action: the module's own first quick-add entry.
    const todos = plusOn('/todos');
    expect(todos).toMatchObject({
      visible: t.nav.create,
      name: t.nav.plusModule(t.todos.meta.name),
      kind: 'module',
    });
    todos.view.unmount();
    // The planner's action takes a sentence, no noun: "Neu: Planer", never "Neu: Ding" (QA round 8, N4).
    usePageActionStore.getState().set({ short: 'Ding', disabled: false, run: () => ran++ });
    const planner = plusOn('/planner');
    expect(planner).toMatchObject({ name: t.nav.plusModule(t.planner.meta.name), kind: 'page' });
    planner.view.unmount();
    usePageActionStore.getState().set(undefined);
    // The vault's password page offers no quick-add entry: there the plus is the plain quick capture.
    expect(plusOn('/accounts')).toMatchObject({ name: t.nav.plusCapture, kind: 'capture' });
  });
});

describe('area frame', () => {
  it('shows the area name in the eyebrow; on the desktop the modules of the area are no row of their own', async () => {
    render(
      <MemoryRouter initialEntries={['/invoices']}>
        <AreaFrame>
          <h1>Rechnungen</h1>
        </AreaFrame>
      </MemoryRouter>,
    );
    const frame = await screen.findByTestId('module-frame');
    expect(within(frame).getByTestId('module-eyebrow')).toHaveTextContent('Geld');
    expect(screen.queryByRole('navigation', { name: t.nav.areaTabs('Geld') })).toBeNull();
  });

  it('leaves pages outside the areas untouched', () => {
    render(
      <MemoryRouter initialEntries={['/settings']}>
        <AreaFrame>
          <h1>Einstellungen</h1>
        </AreaFrame>
      </MemoryRouter>,
    );
    expect(screen.queryByRole('navigation')).toBeNull();
  });
});
