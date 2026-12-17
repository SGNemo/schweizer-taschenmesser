// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { getManifest } from '@/core/modules/registry';
import type * as Contributions from '@/core/modules/contributions';
import type { ModuleManifest } from '@/core/modules/types';
import { settingsRepo } from '@/core/settings/settings';
import { AutoWidgetBody, countableCollections, widgetsOf } from './AutoWidget';
import { COCKPIT_SCOPE, HOME_SCOPE, loadLayout, resetLayout, updateLayout } from './layout';

// „Jetzt wichtig“'s entries can be held back (`attentionGate.held`): a slow source on a first start (P5 b)
const attentionGate = vi.hoisted(() => ({ held: false, wake: new Set<() => void>() }));
vi.mock('@/core/modules/contributions', async (importOriginal) => {
  const m = await importOriginal<typeof Contributions>();
  const { useSyncExternalStore } = await import('react');
  const subscribe = (fn: () => void) => {
    attentionGate.wake.add(fn);
    return () => attentionGate.wake.delete(fn);
  };
  return {
    ...m,
    useAttentionItems: (...args: Parameters<typeof m.useAttentionItems>) => {
      const items = m.useAttentionItems(...args);
      const held = useSyncExternalStore(subscribe, () => attentionGate.held);
      return held ? undefined : items;
    },
  };
});

beforeEach(async () => {
  await db.table('_settings').clear();
  await db.table('_outbox').clear();
  await db.table('todos_task').clear();
});

describe('home layout storage', () => {
  it('keeps the cockpit layout apart from the overview (own scope, own dense/stats flags)', async () => {
    await updateLayout({ sizes: { 'todos:next': 'l' } });
    await updateLayout({ hidden: ['finance:balance'], dense: true, stats: true }, COCKPIT_SCOPE);
    expect(await loadLayout()).toMatchObject({ sizes: { 'todos:next': 'l' }, hidden: [] });
    expect((await loadLayout()).dense).toBeUndefined();
    expect(await loadLayout(COCKPIT_SCOPE)).toEqual({
      order: [],
      hidden: ['finance:balance'],
      sizes: {},
      pinned: [],
      dayLines: true,
      dense: true,
      stats: true,
    });
    await resetLayout(COCKPIT_SCOPE);
    expect(await loadLayout(COCKPIT_SCOPE)).toEqual({
      order: [],
      hidden: [],
      sizes: {},
      pinned: [],
      dayLines: true,
    });
    expect(await settingsRepo.get(HOME_SCOPE)).toMatchObject({ sizes: { 'todos:next': 'l' } });
  });

  it('migrates the old dashboard record on the first edit and leaves it untouched', async () => {
    await settingsRepo.upsert('dashboard', { order: ['todos:next'], hidden: ['finance:balance'] });
    expect(await loadLayout()).toEqual({
      order: ['todos:next'],
      hidden: ['finance:balance'],
      sizes: {},
      pinned: [],
      dayLines: true,
    });
    expect(await settingsRepo.get(HOME_SCOPE)).toBeUndefined();

    await updateLayout({ sizes: { 'todos:next': 'l' } });
    expect(await loadLayout()).toEqual({
      order: ['todos:next'],
      hidden: ['finance:balance'],
      sizes: { 'todos:next': 'l' },
      pinned: [],
      dayLines: true,
    });
    expect(await settingsRepo.get('dashboard')).toMatchObject({ hidden: ['finance:balance'] });
  });

  it('resets to the defaults without touching other records', async () => {
    await updateLayout({ order: ['a:b'], hidden: ['c:d'], sizes: { 'a:b': 'm' } });
    await resetLayout();
    expect(await loadLayout()).toEqual({
      order: [],
      hidden: [],
      sizes: {},
      pinned: [],
      dayLines: true,
    });
  });

  it('adds pinning and the head lines (default on) to a record from an older build without losing any field (migration)', async () => {
    // As written before `pinned` existed: three fields only.
    await settingsRepo.upsert(HOME_SCOPE, {
      order: ['todos:next', 'finance:balance'],
      hidden: ['notes:recent'],
      sizes: { 'todos:next': 'm' },
    });
    expect(await loadLayout()).toEqual({
      order: ['todos:next', 'finance:balance'],
      hidden: ['notes:recent'],
      sizes: { 'todos:next': 'm' },
      pinned: [],
      dayLines: true,
    });

    await updateLayout({ pinned: ['finance:balance'] });
    expect(await loadLayout()).toEqual({
      order: ['todos:next', 'finance:balance'],
      hidden: ['notes:recent'],
      sizes: { 'todos:next': 'm' },
      pinned: ['finance:balance'],
      dayLines: true,
    });
  });

  it('keeps the position and visibility of a module that is switched off', async () => {
    await updateLayout({ order: ['todos:next', 'gone:w'], hidden: ['gone:w'] });
    const layout = await loadLayout();
    expect(layout.order).toContain('gone:w');
    expect(layout.hidden).toContain('gone:w');
  });
});

describe('fallback widget', () => {
  const bare: ModuleManifest = {
    ...getManifest('todos')!,
    id: 'todos',
    name: 'Extern',
    description: 'Ein Modul ohne eigenes Widget.',
    widgets: [],
  };

  it('is generated for a module without widgets, and only then', () => {
    const [w] = widgetsOf(bare);
    expect(w).toMatchObject({ id: 'auto', title: 'Extern', defaultSize: 's' });
    expect(widgetsOf(getManifest('todos')!)[0]!.id).not.toBe('auto');
  });

  it('counts live entries of the module collections and links into the module', async () => {
    await db.table('todos_task').bulkAdd([
      { id: 'a', title: 'x', deletedAt: null },
      { id: 'b', title: 'y', deletedAt: null },
      { id: 'c', title: 'z', deletedAt: 123 },
    ]);
    render(
      <MemoryRouter>
        <AutoWidgetBody manifest={bare} />
      </MemoryRouter>,
    );
    expect(await screen.findByText(/Ein Modul ohne eigenes Widget/)).toBeInTheDocument();
    expect(await screen.findByText(/^\d+ Einträge?$/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Extern öffnen' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/todos/),
    );
  });

  it('counts nothing for modules without countable data', () => {
    expect(countableCollections(getManifest('disk')!)).toEqual([]);
    expect(countableCollections(getManifest('accounts')!)).toEqual([]);
  });
});

describe('„Noch einzurichten“ (QA round 7 H1)', () => {
  it('only the cards that can be empty for a new person say whether they are set up', async () => {
    const { allManifests } = await import('@/core/modules/registry');
    const keys = allManifests.flatMap((m) =>
      m.widgets.filter((w) => w.setup).map((w) => `${m.id}:${w.id}`),
    );
    expect(keys.sort()).toEqual(['accounts:status', 'music:player', 'weather:today']);
  });

  it('the vault says "not set up" from its header only, never from an entry', async () => {
    const src = (await import('../modules/accounts/widgetSetup.ts?raw')).default;
    expect(src).toMatch(/useHeaderState/);
    expect(src).not.toMatch(/entr(y|ies)Repo|decrypt|session/i);
  });

  it('lists each card with its name and one step of full touch height', async () => {
    const { SetupRow } = await import('./SetupRow');
    render(
      <MemoryRouter>
        <SetupRow
          items={[
            {
              key: 'weather:today',
              title: 'Wetter heute',
              hue: 'moss',
              icon: 'sun',
              step: { action: 'Ort wählen', to: '/weather' },
            },
          ]}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Noch einzurichten' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Wetter heute: Ort wählen' })).toBeInTheDocument();
  });

  it('draws nothing without such cards', async () => {
    const { SetupRow } = await import('./SetupRow');
    const { container } = render(
      <MemoryRouter>
        <SetupRow items={[]} />
      </MemoryRouter>,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe('„Mehr anzeigen“ in „Ruhig“ (QA 8 T1)', () => {
  async function drawHome() {
    const { Home } = await import('./Home');
    const { useUiStore } = await import('@/stores/ui');
    localStorage.removeItem('tm-home-view');
    useUiStore.setState({ homeView: 'calm' });
    return render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );
  }
  const more = /^Mehr anzeigen · \d+ Karten?$/;

  it('opens the other cards in place, closes them again and never writes the view', async () => {
    const user = (await import('@testing-library/user-event')).default.setup();
    await drawHome();
    const button = await screen.findByRole('button', { name: more }, { timeout: 8000 });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('home-area-money')).toBeNull();

    await user.click(button);
    const open = await screen.findByRole('button', { name: 'Weniger anzeigen' });
    // the same button, focus stays on it, the view is still the calm one (nothing stored)
    expect(open).toBe(button);
    expect(open).toHaveAttribute('aria-expanded', 'true');
    expect(open).toHaveFocus();
    expect(screen.getAllByTestId(/^home-area-/).length).toBeGreaterThan(0);
    const { useUiStore } = await import('@/stores/ui');
    expect(useUiStore.getState().homeView).toBe('calm');
    expect(localStorage.getItem('tm-home-view')).toBeNull();

    await user.click(open);
    expect(await screen.findByRole('button', { name: more })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(screen.queryAllByTestId(/^home-area-/)).toHaveLength(0);
  });

  it('is closed again after a reload (the state is the visit’s, not stored)', async () => {
    const user = (await import('@testing-library/user-event')).default.setup();
    const first = await drawHome();
    await user.click(await screen.findByRole('button', { name: more }, { timeout: 8000 }));
    expect(await screen.findByRole('button', { name: 'Weniger anzeigen' })).toBeInTheDocument();
    first.unmount();
    await drawHome();
    expect(await screen.findByRole('button', { name: more }, { timeout: 8000 })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });
});

describe('„Der Tag im Kopf“: the morning lines of „Kurz“ (QA 8 T2)', () => {
  const mod = (id: string, enabled = true) => ({
    id,
    enabled,
    dataPolicy: null,
    createdAt: 1,
    updatedAt: 1,
    deviceId: 't',
    deletedAt: null,
    _f: {},
  });
  const task = { listId: 'inbox', done: false, priority: 0, order: 0 };

  beforeEach(async () => {
    const { setNow } = await import('@/core/time/now');
    const { eventRepo } = await import('@/modules/calendar/repo');
    const { taskRepo } = await import('@/modules/todos/repo');
    for (const t of ['calendar_event', '_modules']) await db.table(t).clear();
    setNow(() => new Date(2026, 11, 8, 7, 30).getTime());
    await db.table('_modules').bulkPut([mod('calendar'), mod('todos')]);
    await eventRepo.create({
      title: 'Zahnarzt',
      allDay: false,
      startDate: '2026-12-08',
      startTime: '08:00',
      endTime: '09:00',
    } as never);
    await eventRepo.create({
      title: 'Medikament nehmen',
      kind: 'reminder',
      allDay: false,
      startDate: '2026-12-09',
      startTime: '08:00',
    } as never);
    await eventRepo.create({
      title: 'Physio',
      allDay: false,
      startDate: '2026-12-09',
      startTime: '09:00',
      endTime: '10:00',
    } as never);
    await taskRepo.create({ ...task, title: 'Recherche', dueDate: '2026-12-06' });
    await taskRepo.create({ ...task, title: 'Lesen', dueDate: '2026-12-07' });
    // due today: „Jetzt dran“ picks it first, so „Fällig“ does not name it
    await taskRepo.create({ ...task, title: 'Steuer', dueDate: '2026-12-08' });
  });

  afterEach(async () => {
    const { setNow } = await import('@/core/time/now');
    setNow();
  });

  async function drawHome() {
    const { Home } = await import('./Home');
    const { useUiStore } = await import('@/stores/ui');
    useUiStore.setState({ homeView: 'calm', homeEditing: false });
    return render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );
  }
  const head = () => screen.findByTestId('head-lines', {}, { timeout: 8000 });

  it('three lines under the date, each one link; the card and the strip say nothing twice', async () => {
    await drawHome();
    const lines = await head();
    const links = lines.querySelectorAll('a');
    expect([...links].map((a) => a.getAttribute('href'))).toEqual([
      '/calendar?view=day&date=2026-12-08',
      '/todos',
      '/calendar?view=day&date=2026-12-09',
    ]);
    expect(screen.getByTestId('head-line-today')).toHaveTextContent(
      /^Heutein 30 Min · 08:00 Zahnarzt$/,
    );
    expect(screen.getByTestId('head-line-due')).toHaveTextContent(
      /^FälligRecherche \(seit So\.\) · Lesen \(seit Mo\.\)$/,
    );
    // the appointment before the medication reminder
    expect(screen.getByTestId('head-line-tomorrow')).toHaveTextContent(
      /^Morgen09:00 Physio · 1 weitere$/,
    );
    expect(lines.querySelector('svg, img')).toBeNull();
    // „Jetzt dran“ names „Steuer“; the card leaves out its appointments and „in n Min“
    expect(await screen.findByTestId('next-card', {}, { timeout: 8000 })).toHaveTextContent(
      'Steuer',
    );
    expect(screen.queryByTestId('today-appointments')).toBeNull();
    expect(screen.queryByTestId('today-until')).toBeNull();
    // the strip leaves out the ToDo entry and the next appointment
    expect(screen.queryByText(/ToDos für heute/)).toBeNull();
    expect(screen.queryByText(/Zahnarzt/, { selector: '[data-testid="attention"] *' })).toBeNull();
  });

  it('the switch off: the page as before – no lines, the card names the appointment, the strip the ToDos', async () => {
    await updateLayout({ dayLines: false });
    await drawHome();
    expect(await screen.findByTestId('next-card', {}, { timeout: 8000 })).toBeInTheDocument();
    expect(await screen.findByTestId('today-until', {}, { timeout: 8000 })).toHaveTextContent(
      'Zahnarzt',
    );
    expect(await screen.findByTestId('attention', {}, { timeout: 8000 })).toHaveTextContent(
      '3 ToDos für heute',
    );
    expect(screen.queryByTestId('head-lines')).toBeNull();
  });

  it('with the agenda added to „Kurz“ only „Fällig“ stays a line', async () => {
    const { AGENDA_KEY } = await import('./attentionFold');
    await updateLayout({ pinned: [AGENDA_KEY] });
    await drawHome();
    await head();
    expect(screen.getByTestId('head-line-due')).toBeInTheDocument();
    expect(screen.queryByTestId('head-line-today')).toBeNull();
    expect(screen.queryByTestId('head-line-tomorrow')).toBeNull();
  });

  it('the ToDos off: no line „Fällig“; the calendar off: no line „Heute“ or „Morgen“', async () => {
    await db.table('_modules').put(mod('todos', false));
    const first = await drawHome();
    await head();
    expect(screen.getByTestId('head-line-today')).toBeInTheDocument();
    expect(screen.queryByTestId('head-line-due')).toBeNull();
    first.unmount();

    await db.table('_modules').bulkPut([mod('todos'), mod('calendar', false)]);
    await drawHome();
    // the module states arrive live
    expect(await screen.findByTestId('head-line-due', {}, { timeout: 8000 })).toBeInTheDocument();
    await vi.waitFor(() => expect(screen.queryByTestId('head-line-today')).toBeNull());
    expect(screen.queryByTestId('head-line-tomorrow')).toBeNull();
  });

  it('with the height noted last time, a quiet reserve stands for the lines until they are read (P5 A)', async () => {
    const { rememberSizes } = await import('./sizeMemory');
    rememberSizes('calm', window.innerWidth, { blocks: { lines: 96 } });
    await drawHome();
    // before the layout and the lines' data are read: the reserve of the noted height, decoration only
    const reserve = screen.getByTestId('head-lines-reserve');
    expect(reserve).toHaveAttribute('aria-hidden', 'true');
    expect(reserve.style.getPropertyValue('--block-reserve')).toBe('96px');
    await head();
    expect(screen.queryByTestId('head-lines-reserve')).toBeNull();
  });

  it('in the last 2-column row the lines stand in the aside: read from that place’s note, also without a strip (P5 b)', async () => {
    const { rememberSizes } = await import('./sizeMemory');
    rememberSizes('calm', window.innerWidth, { blocks: { lines: 60, linesZone: 92 } });
    // the zone wrapper as wide as the band's frame (65 rem); jsdom lays nothing out
    const rect = HTMLElement.prototype.getBoundingClientRect;
    const spy = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        return String(this.className).includes('calmZone')
          ? ({ width: 1040, height: 0, top: 0, left: 0, right: 1040, bottom: 0 } as DOMRect)
          : rect.call(this);
      });
    try {
      await drawHome();
      expect(
        screen.getByTestId('head-lines-reserve').style.getPropertyValue('--block-reserve'),
      ).toBe('92px');
      await head();
      expect(screen.getByTestId('head-lines').closest('[class*="calmZone"]')?.className).toMatch(
        /lined/,
      );
      // the cards stand in the main zone beside it
      expect((await screen.findByTestId('home-grid')).className).toMatch(/zoned/);
    } finally {
      spy.mockRestore();
    }
  });

  it('the lines turned off: their noted height is forgotten once the layout is read', async () => {
    const { rememberSizes, readSizeStore, sizesOf } = await import('./sizeMemory');
    rememberSizes('calm', window.innerWidth, { blocks: { lines: 96 } });
    await updateLayout({ dayLines: false });
    await drawHome();
    await vi.waitFor(
      () =>
        expect(sizesOf(readSizeStore(), 'calm', window.innerWidth)?.blocks.lines).toBeUndefined(),
      { timeout: 8000 },
    );
  });

  it('the switch sits under „Anpassen“ → „Karten“, on by default, and writes the synced layout', async () => {
    const user = (await import('@testing-library/user-event')).default.setup();
    const { useUiStore } = await import('@/stores/ui');
    await drawHome();
    await head();
    useUiStore.setState({ homeEditing: true });
    await user.click(await screen.findByRole('button', { name: 'Karten' }));
    const toggle = await screen.findByRole('switch', { name: /Der Tag im Kopf/ });
    expect(toggle).toBeChecked();
    await user.click(toggle);
    await vi.waitFor(async () => expect((await loadLayout()).dayLines).toBe(false));
    expect(await settingsRepo.get(HOME_SCOPE)).toMatchObject({ dayLines: false });
  });
});

describe('placeholders in final size instead of hidden cards (P5 A)', () => {
  const mod = (id: string) => ({
    id,
    enabled: true,
    dataPolicy: null,
    createdAt: 1,
    updatedAt: 1,
    deviceId: 't',
    deletedAt: null,
    _f: {},
  });

  beforeEach(async () => {
    await db.table('_modules').clear();
    await db.table('_modules').bulkPut(['todos', 'calendar', 'notes', 'habits'].map(mod));
    // the build-up holds steps only with a ResizeObserver (jsdom has none)
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.removeItem('tm-overview-sizes');
  });

  it('cards of the next step stand as their shell, out of the tab order, then mount in their places', async () => {
    const { rememberSizes } = await import('./sizeMemory');
    const { Home } = await import('./Home');
    const { useUiStore } = await import('@/stores/ui');
    useUiStore.setState({ homeView: 'all', homeEditing: false });
    rememberSizes('all', window.innerWidth, { cards: { 'todos:next': 321 } });
    // every state the grid's cards pass through, in DOM order
    const seen: { key: string; placeholder: boolean }[][] = [];
    const watch = new MutationObserver(() => {
      const grid = document.querySelector('[data-testid="home-grid"]');
      if (!grid) return;
      seen.push(
        Array.from(grid.querySelectorAll(':scope > [data-testid^="widget-"]')).map((el) => ({
          key: el.getAttribute('data-testid')!,
          placeholder: el.hasAttribute('data-placeholder'),
        })),
      );
    });
    watch.observe(document.body, { childList: true, subtree: true, attributes: true });
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );
    const grid = await screen.findByTestId('home-grid', {}, { timeout: 8000 });
    // a placeholder: the card's title, no widget body, not focusable, its noted height as its reserve
    await vi.waitFor(() => expect(grid.querySelector('[data-placeholder]')).not.toBeNull(), {
      timeout: 8000,
    });
    const placeholder = grid.querySelector<HTMLElement>('[data-placeholder]')!;
    expect(placeholder).toHaveAttribute('inert');
    expect(placeholder.querySelector('h2')?.textContent).toBeTruthy();
    expect(placeholder.querySelector('[aria-busy]')).toBeNull();
    expect(
      grid.querySelector('[data-testid="widget-todos:next"]')!.getAttribute('style'),
    ).toContain('--reserve: 321px');
    // then every card is mounted, none is a placeholder any more
    await vi.waitFor(() => expect(grid.querySelector('[data-placeholder]')).toBeNull(), {
      timeout: 8000,
    });
    watch.disconnect();
    const final = Array.from(grid.querySelectorAll(':scope > [data-testid^="widget-"]')).map((el) =>
      el.getAttribute('data-testid'),
    );
    expect(final.length).toBeGreaterThan(2);
    // the page had its full length while it built up: the same cards in the same order at every step
    const withPlaceholders = seen.filter((s) => s.some((c) => c.placeholder));
    expect(withPlaceholders.length).toBeGreaterThan(0);
    for (const s of withPlaceholders) expect(s.map((c) => c.key)).toEqual(final);
  });

  it('a waiting card’s content is inert and the card busy exactly while it waits, live once released', async () => {
    const { Home } = await import('./Home');
    const { useUiStore } = await import('@/stores/ui');
    useUiStore.setState({ homeView: 'all', homeEditing: false });
    // every state of every mounted card: held (data-wait / data-loading) and whether its body is inert
    const states: { held: boolean; inert: boolean; busy: boolean }[] = [];
    const watch = new MutationObserver(() => {
      for (const body of Array.from(document.querySelectorAll('[data-card-body]'))) {
        const card = body.closest('[data-testid^="widget-"]')!;
        states.push({
          held: card.hasAttribute('data-wait') || card.hasAttribute('data-loading'),
          inert: body.hasAttribute('inert'),
          busy: card.getAttribute('aria-busy') === 'true',
        });
      }
    });
    watch.observe(document.body, { childList: true, subtree: true, attributes: true });
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );
    const grid = await screen.findByTestId('home-grid', {}, { timeout: 8000 });
    await vi.waitFor(() => expect(states.some((s) => s.held && s.inert)).toBe(true), {
      timeout: 8000,
    });
    // released: no card waits, no body is inert
    await vi.waitFor(
      () => {
        expect(grid.querySelector('[data-placeholder],[data-wait],[data-loading]')).toBeNull();
        expect(grid.querySelectorAll('[data-card-body]').length).toBeGreaterThan(2);
      },
      { timeout: 8000 },
    );
    watch.disconnect();
    for (const body of Array.from(grid.querySelectorAll('[data-card-body]')))
      expect(body).not.toHaveAttribute('inert');
    expect(grid.querySelector(':scope > [aria-busy]')).toBeNull();
    // never one without the other (the mark, `inert` and `aria-busy` change in the same step)
    for (const s of states) expect([s.inert, s.busy]).toEqual([s.held, s.held]);
  });

  it('a card that shows only its empty state is compact (`data-compact`), never while editing (2026-12-16)', async () => {
    const { Home } = await import('./Home');
    const { useUiStore } = await import('@/stores/ui');
    useUiStore.setState({ homeView: 'all', homeEditing: false });
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );
    const grid = await screen.findByTestId('home-grid', {}, { timeout: 8000 });
    const cards = () =>
      Array.from(grid.querySelectorAll<HTMLElement>(':scope > [data-testid^="widget-"]'));
    const emptyBody = (el: HTMLElement) =>
      el.querySelector('[data-card-body] [data-empty]') !== null;
    await vi.waitFor(
      () => {
        expect(grid.querySelector('[data-placeholder],[data-wait],[data-loading]')).toBeNull();
        expect(cards().some(emptyBody)).toBe(true);
      },
      { timeout: 8000 },
    );
    // the mark follows the widget's own empty state, card by card
    for (const el of cards())
      expect(el.hasAttribute('data-compact'), el.dataset.testid).toBe(emptyBody(el));
    // the edit mode keeps every card in its normal form
    act(() => useUiStore.setState({ homeEditing: true }));
    await vi.waitFor(() => expect(grid.querySelector('[data-compact]')).toBeNull());
    expect(cards().some(emptyBody)).toBe(true);
    act(() => useUiStore.setState({ homeEditing: false }));
    await vi.waitFor(() => expect(grid.querySelector('[data-compact]')).not.toBeNull());
  });

  it('a first start’s block defaults swap together: the agenda’s data alone swaps nothing (P5 b)', async () => {
    const { Home, BLOCKS_CAP_MS } = await import('./Home');
    const { useUiStore } = await import('@/stores/ui');
    const { taskRepo } = await import('@/modules/todos/repo');
    // a wide window (the defaults are reserved there only)
    const wide = { matches: true };
    vi.stubGlobal('matchMedia', (query: string) => ({
      get matches() {
        return query === '(min-width: 900px)' && wide.matches;
      },
      media: query,
      addEventListener() {},
      removeEventListener() {},
    }));
    await taskRepo.create({
      listId: 'inbox',
      done: false,
      priority: 0,
      order: 0,
      title: 'Steuer',
      dueDate: '2020-01-01',
    });
    useUiStore.setState({ homeView: 'all', homeEditing: false });
    attentionGate.held = true;
    // every DOM state of the two blocks: reserve (true) or real (false)
    const states: string[] = [];
    const mo = new MutationObserver(() => {
      const agenda = document.querySelector('[data-testid="agenda-reserve"]') !== null;
      const strip = document.querySelector('[data-testid="attention-reserve"]') !== null;
      const s = `${agenda ? 'A' : 'a'}${strip ? 'S' : 's'}`;
      if (states.at(-1) !== s) states.push(s);
    });
    mo.observe(document.body, { childList: true, subtree: true });
    try {
      render(
        <MemoryRouter>
          <Home />
        </MemoryRouter>,
      );
      // past the blocks' cap: the agenda has its data (before, it swapped here), the strip's entries do not come
      await new Promise((r) => setTimeout(r, BLOCKS_CAP_MS + 300));
      expect(screen.getByTestId('agenda-reserve')).toBeInTheDocument();
      expect(screen.getByTestId('attention-reserve')).toBeInTheDocument();
      expect(screen.queryByTestId('agenda')).toBeNull();
      // the cards are released all the same (by the blocks' cap, as before), the blocks keep their reserves
      await vi.waitFor(
        () => expect(screen.getByTestId('home-grid').querySelector('[data-wait]')).toBeNull(),
        { timeout: 4000 },
      );
      expect(screen.getByTestId('agenda-reserve')).toBeInTheDocument();
      expect(screen.getByTestId('attention-reserve')).toBeInTheDocument();
      // the entries come: both blocks are real in the same commit
      act(() => {
        attentionGate.held = false;
        for (const fn of attentionGate.wake) fn();
      });
      expect(await screen.findByTestId('agenda', {}, { timeout: 8000 })).toBeInTheDocument();
      expect(await screen.findByTestId('attention', {}, { timeout: 8000 })).toBeInTheDocument();
      expect(screen.queryByTestId('attention-reserve')).toBeNull();
      expect(states.filter((x) => x === 'aS' || x === 'As')).toEqual([]);
      expect(states.at(-1)).toBe('as');
    } finally {
      mo.disconnect();
      attentionGate.held = false;
      wide.matches = false;
    }
  }, 20_000);

  describe('a phone start waits for the blocks’ data (P5 c)', () => {
    // the phone form: no wide query matches
    const phone = () =>
      vi.stubGlobal('matchMedia', (query: string) => ({
        matches: false,
        media: query,
        addEventListener() {},
        removeEventListener() {},
      }));
    const grid = () => document.querySelector('[data-testid="home-grid"]');
    const held = () => grid()?.getAttribute('data-hold') === 'unknown';
    const strip = () => document.querySelector('[data-testid="attention"]') !== null;
    // Fake time moves only here, in small steps, with IndexedDB and React let through between them (both run outside
    // the faked timers).
    const advance = async (ms: number, until?: () => boolean) => {
      for (let t = 0; t < ms; t += 50) {
        if (until?.()) return;
        await act(async () => {
          await vi.advanceTimersByTimeAsync(50);
          await new Promise((r) => setImmediate(r));
        });
      }
    };
    const start = async () => {
      const { taskRepo } = await import('@/modules/todos/repo');
      const { useUiStore } = await import('@/stores/ui');
      await taskRepo.create({
        listId: 'inbox',
        done: false,
        priority: 0,
        order: 0,
        title: 'Steuer',
        dueDate: '2020-01-01',
      });
      useUiStore.setState({ homeView: 'all', homeEditing: false });
      phone();
      attentionGate.held = true;
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
      const { Home } = await import('./Home');
      render(
        <MemoryRouter>
          <Home />
        </MemoryRouter>,
      );
      // mounted and every other answer read, all at fake time 0
      await vi.waitFor(() => expect(grid()).not.toBeNull(), { timeout: 8000 });
      await vi.waitFor(
        () => expect(grid()!.querySelector('[data-testid^="widget-"]')).not.toBeNull(),
        {
          timeout: 8000,
        },
      );
    };
    afterEach(() => {
      vi.useRealTimers();
      attentionGate.held = false;
    });

    it('a first start: held past the blocks’ cap while the strip’s data is missing, released together with the strip', async () => {
      const { BLOCKS_CAP_MS } = await import('./Home');
      const states: string[] = [];
      const mo = new MutationObserver(() => {
        const s = `${held() ? 'H' : 'h'}${strip() ? 'S' : 's'}`;
        if (states.at(-1) !== s) states.push(s);
      });
      mo.observe(document.body, { childList: true, subtree: true, attributes: true });
      try {
        await start();
        expect(held()).toBe(true);
        // well past the short cap and the cards’ build-up after it (released by that cap, the grid stands before this)
        await advance(BLOCKS_CAP_MS + 5000);
        // the grid still waits unpainted, no strip
        expect(held()).toBe(true);
        expect(strip()).toBe(false);
        // the entries come: the grid and the strip stand
        act(() => {
          attentionGate.held = false;
          for (const fn of attentionGate.wake) fn();
        });
        await advance(3000, () => !held() && strip());
        expect(held()).toBe(false);
        expect(strip()).toBe(true);
        // never a painted grid without the strip above it
        expect(states.filter((x) => x === 'hs')).toEqual([]);
      } finally {
        mo.disconnect();
      }
    }, 30_000);

    it('a first start: released at `COLD_SWAP_CAP_MS` at the latest (a source that never answers)', async () => {
      const { COLD_SWAP_CAP_MS } = await import('./Home');
      await start();
      await advance(COLD_SWAP_CAP_MS - 500);
      expect(held()).toBe(true);
      await advance(2000, () => !held());
      expect(held()).toBe(false);
      expect(strip()).toBe(false);
    }, 30_000);

    it('a warm start (a note for this view and width) keeps the blocks’ short cap', async () => {
      const { BLOCKS_CAP_MS } = await import('./Home');
      const { rememberSizes } = await import('./sizeMemory');
      rememberSizes('all', window.innerWidth, { cards: { 'todos:next': 321 } });
      await start();
      await advance(BLOCKS_CAP_MS - 500);
      expect(held()).toBe(true);
      await advance(2000, () => !held());
      expect(held()).toBe(false);
      expect(strip()).toBe(false);
    }, 30_000);
  });
});
