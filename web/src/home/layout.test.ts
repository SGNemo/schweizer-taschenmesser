import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LAYOUT,
  effectiveSize,
  mergeOrder,
  migrateLegacyLayout,
  moveKey,
  orderWidgets,
  CALM_DEFAULTS,
  FRONT_WIDGETS,
  resolveLayout,
  FOLDED_INTO_TODAY,
  isCalmVisible,
  toggleHidden,
  togglePinned,
  TODAY_KEY,
  CALM_STAND_IN,
  withoutFolded,
  withSize,
  loadLayout,
  resetLayout,
  updateLayout,
} from './layout';

const w = (...keys: string[]) => keys.map((key) => ({ key }));
const layout = (order: string[], hidden: string[] = [], pinned: string[] = []) => ({
  order,
  hidden,
  sizes: {},
  pinned,
  dayLines: true,
});

describe('home layout', () => {
  it('keeps manifest order without a saved layout', () => {
    expect(orderWidgets(w('a', 'b', 'c'), layout([])).map((x) => x.key)).toEqual(['a', 'b', 'c']);
  });

  it('QA round 7 H1 (G7): "Geld" follows the Heute card unless the person saved a place for it', () => {
    expect(FRONT_WIDGETS).toEqual(['todos:next', 'calendar:next', 'finance:free']);
    const keys = w('a', 'finance:free', 'b', 'todos:next');
    expect(orderWidgets(keys, layout([])).map((x) => x.key)).toEqual([
      'todos:next',
      'finance:free',
      'a',
      'b',
    ]);
    // a saved place wins; a saved order without the card puts it first among the unsaved ones
    expect(orderWidgets(keys, layout(['a', 'b', 'finance:free'])).map((x) => x.key)).toEqual([
      'a',
      'b',
      'finance:free',
      'todos:next',
    ]);
  });

  it('applies the saved order; new widgets go last in manifest order', () => {
    const list = orderWidgets(w('a', 'b', 'c', 'd'), layout(['c', 'a']));
    expect(list.map((x) => x.key)).toEqual(['c', 'a', 'b', 'd']);
  });

  it('ignores saved keys that are no longer available', () => {
    expect(orderWidgets(w('a', 'b'), layout(['gone', 'b', 'a'])).map((x) => x.key)).toEqual([
      'b',
      'a',
    ]);
  });

  it('moves a key onto the position of another', () => {
    expect(moveKey(['a', 'b', 'c', 'd'], 'a', 'c')).toEqual(['b', 'c', 'a', 'd']);
    expect(moveKey(['a', 'b', 'c', 'd'], 'd', 'b')).toEqual(['a', 'd', 'b', 'c']);
    expect(moveKey(['a', 'b'], 'a', 'a')).toEqual(['a', 'b']);
    expect(moveKey(['a', 'b'], 'a', 'zzz')).toEqual(['a', 'b']);
  });

  it('keeps positions of unavailable widgets when saving', () => {
    expect(mergeOrder(['b', 'a'], layout(['x', 'a', 'b', 'y']))).toEqual(['b', 'a', 'x', 'y']);
  });

  it('toggles hidden keys', () => {
    expect(toggleHidden(layout([], []), 'a')).toEqual(['a']);
    expect(toggleHidden(layout([], ['a', 'b']), 'a')).toEqual(['b']);
  });
});

describe('home layout: sizes', () => {
  const w = { sizes: ['s', 'm'] as const, defaultSize: 's' as const };
  it('falls back to the default when nothing (valid) is chosen', () => {
    expect(effectiveSize(w, 'a:x', DEFAULT_LAYOUT)).toBe('s');
    expect(effectiveSize(w, 'a:x', { ...DEFAULT_LAYOUT, sizes: { 'a:x': 'l' } })).toBe('s');
    expect(effectiveSize(w, 'a:x', { ...DEFAULT_LAYOUT, sizes: { 'a:x': 'm' } })).toBe('m');
  });

  it('stores the default size as "no choice"', () => {
    const base = { ...DEFAULT_LAYOUT, sizes: { 'a:x': 'm' as const } };
    expect(withSize(base, 'a:x', 's', 's')).toEqual({});
    expect(withSize(DEFAULT_LAYOUT, 'a:x', 'm', 's')).toEqual({ 'a:x': 'm' });
  });
});

describe('home layout: migration of the old dashboard settings', () => {
  it('keeps order and hidden keys, adds empty sizes', () => {
    expect(migrateLegacyLayout({ order: ['b:x', 'a:y'], hidden: ['a:y'] })).toEqual({
      order: ['b:x', 'a:y'],
      hidden: ['a:y'],
      sizes: {},
      pinned: [],
      dayLines: true,
    });
  });

  it('tolerates missing or broken legacy values', () => {
    expect(migrateLegacyLayout(undefined)).toEqual(DEFAULT_LAYOUT);
    expect(migrateLegacyLayout({ order: 'x', hidden: ['k'] })).toEqual({
      order: [],
      hidden: ['k'],
      sizes: {},
      pinned: [],
      dayLines: true,
    });
  });

  it('uses the legacy record only until a home record exists', () => {
    const legacy = { order: ['a:x'], hidden: ['b:y'] };
    expect(resolveLayout(undefined, legacy).hidden).toEqual(['b:y']);
    expect(resolveLayout({ order: ['c:z'], hidden: [], sizes: {} }, legacy).order).toEqual(['c:z']);
    // a partial home record (e.g. written by an older build) is completed with defaults
    expect(resolveLayout({ hidden: ['q:r'] }, legacy)).toEqual({
      order: [],
      hidden: ['q:r'],
      sizes: {},
      pinned: [],
      dayLines: true,
    });
  });

  it('maps the widget of the former system module to "Dieser PC"', () => {
    expect(
      resolveLayout(
        {
          order: ['system:status', 'a:x'],
          hidden: ['system:status'],
          sizes: { 'system:status': 'm' },
        },
        undefined,
      ),
    ).toEqual({
      order: ['disk:system', 'a:x'],
      hidden: ['disk:system'],
      sizes: { 'disk:system': 'm' },
      pinned: [],
      dayLines: true,
    });
  });

  describe('"Offene ToDos" onto the one ToDo card (handoff 1 §4.7), on the overview and in the cockpit', () => {
    type Saved = {
      order: string[];
      hidden: string[];
      sizes: Record<string, 's' | 'm' | 'l'>;
      pinned: string[];
    };
    const cases: [string, Saved, Partial<Saved>][] = [
      [
        "both in order: the one card at todos:next's place",
        { order: ['todos:open', 'a:x', 'todos:next'], hidden: [], sizes: {}, pinned: [] },
        { order: ['a:x', 'todos:next'] },
      ],
      [
        'only todos:open in order: the one card at its place',
        { order: ['a:x', 'todos:open', 'b:y'], hidden: [], sizes: {}, pinned: [] },
        { order: ['a:x', 'todos:next', 'b:y'] },
      ],
      [
        'todos:next hidden, todos:open shown: shown (a ToDo card was wanted)',
        { order: ['todos:next', 'todos:open'], hidden: ['todos:next'], sizes: {}, pinned: [] },
        { order: ['todos:next'], hidden: [] },
      ],
      [
        'both hidden: hidden',
        {
          order: ['todos:next', 'todos:open'],
          hidden: ['todos:next', 'todos:open'],
          sizes: {},
          pinned: [],
        },
        { order: ['todos:next'], hidden: ['todos:next', 'todos:open'] },
      ],
      [
        "sizes: todos:next's, else todos:open's",
        {
          order: ['todos:open', 'todos:next'],
          hidden: [],
          sizes: { 'todos:open': 's', 'todos:next': 'm' },
          pinned: [],
        },
        { sizes: { 'todos:next': 'm' } },
      ],
      [
        "sizes: todos:open's when todos:next has none",
        {
          order: ['todos:open', 'todos:next'],
          hidden: [],
          sizes: { 'todos:open': 's' },
          pinned: [],
        },
        { sizes: { 'todos:next': 's' } },
      ],
      [
        'only todos:open hidden (hiding writes `hidden` alone, `order` empty): the ToDo card stays',
        { order: [], hidden: ['todos:open'], sizes: {}, pinned: [] },
        { order: [], hidden: [] },
      ],
      [
        'todos:next hidden, todos:open never touched (visible by default, `order` empty): shown',
        { order: [], hidden: ['todos:next'], sizes: {}, pinned: [] },
        { order: [], hidden: [] },
      ],
      [
        'todos:open placed first, todos:next hidden without a place: the card takes the first place',
        { order: ['todos:open', 'a:x'], hidden: ['todos:next'], sizes: {}, pinned: [] },
        { order: ['todos:next', 'a:x'], hidden: [] },
      ],
      [
        'pinned if either was',
        { order: ['todos:open', 'todos:next'], hidden: [], sizes: {}, pinned: ['todos:open'] },
        { pinned: ['todos:next'] },
      ],
    ];
    it.each(cases)('%s – and mapping again changes nothing', (_, saved) => {
      const once = resolveLayout(saved, undefined);
      expect(resolveLayout(once, undefined)).toEqual(once);
    });
    it.each(cases)('%s', (_, saved, after) => {
      // one resolver for both scopes (`loadLayout(HOME_SCOPE | COCKPIT_SCOPE)` → `resolveLayout`)
      for (const extra of [{}, { dense: true, stats: true }])
        expect(resolveLayout({ ...saved, ...extra }, undefined)).toMatchObject(after);
    });
  });

  it('hiding the ToDo card stores the old key beside it, so the card stays hidden; showing it removes both', () => {
    const base = resolveLayout({ order: [], hidden: [], sizes: {} }, undefined);
    const hidden = toggleHidden(base, 'todos:next');
    expect(hidden).toEqual(['todos:next', 'todos:open']);
    const after = resolveLayout({ ...base, hidden }, undefined);
    expect(after.hidden).toEqual(['todos:next', 'todos:open']);
    expect(toggleHidden(after, 'todos:next')).toEqual([]);
    expect(togglePinned(after, 'todos:next').hidden).toEqual([]);
    // every other key as before
    expect(toggleHidden(base, 'finance:free')).toEqual(['finance:free']);
  });

  it('keeps the outcomes of the older mappings (mail, finance, system): hidden and first place carry over', () => {
    expect(
      resolveLayout(
        { order: ['disk:system', 'system:status'], hidden: ['disk:system'], sizes: {} },
        undefined,
      ),
    ).toMatchObject({ order: ['disk:system'], hidden: ['disk:system'] });
    expect(
      resolveLayout({ order: [], hidden: ['mail:unread'], sizes: { 'mail:top': 's' } }, undefined),
    ).toMatchObject({ hidden: ['mail:inbox'], sizes: { 'mail:inbox': 's' } });
  });

  it("maps mail's three old widgets onto the one inbox widget, once", () => {
    expect(
      resolveLayout(
        { order: ['mail:top', 'a:x', 'mail:unread', 'mail:invoices'], hidden: [], sizes: {} },
        undefined,
      ).order,
    ).toEqual(['mail:inbox', 'a:x']);
  });

  it('moves "Diesen Monat" onto the card "Geld": order, hidden, size s and pin kept', () => {
    expect(
      resolveLayout(
        {
          order: ['finance:month', 'finance:balance'],
          hidden: ['finance:month'],
          sizes: { 'finance:month': 's' },
          pinned: ['finance:month'],
        },
        undefined,
      ),
    ).toEqual({
      order: ['finance:free', 'finance:balance'],
      hidden: ['finance:free'],
      sizes: { 'finance:free': 's' },
      pinned: ['finance:free'],
      dayLines: true,
    });
  });

  it('falls back to the defaults on an invalid home record', () => {
    expect(resolveLayout({ sizes: { 'a:x': 'xl' } }, undefined)).toEqual(DEFAULT_LAYOUT);
  });
});

describe('home layout: pinned widgets (additive field)', () => {
  it('reads a record written before pinning without losing anything', () => {
    const stored = { order: ['a:x', 'b:y'], hidden: ['c:z'], sizes: { 'a:x': 'm' } };
    expect(resolveLayout(stored, undefined)).toEqual({ ...stored, pinned: [], dayLines: true });
  });

  it('keeps stored pins and maps legacy keys inside them', () => {
    const stored = { order: [], hidden: [], sizes: {}, pinned: ['a:x', 'system:status'] };
    expect(resolveLayout(stored, undefined).pinned).toEqual(['a:x', 'disk:system']);
  });

  it('pins and unpins; pinning shows a hidden widget again', () => {
    const base = layout([], ['a:x'], []);
    expect(togglePinned(base, 'a:x')).toEqual({ pinned: ['a:x'], hidden: [] });
    expect(togglePinned(layout([], [], ['a:x', 'b:y']), 'a:x')).toEqual({
      pinned: ['b:y'],
      hidden: [],
    });
  });

  it('shows the Heute card and the pins in the calm view, nothing else', () => {
    const saved = layout([], [], ['finance:balance']);
    expect(isCalmVisible(TODAY_KEY, saved)).toBe(true);
    expect(isCalmVisible('finance:balance', saved)).toBe(true);
    expect(isCalmVisible('todos:open', saved)).toBe(false);
    // QA round 7 H3: the Heute card holds the routines' and habits' rows – their cards are not repeated beside it
    expect(CALM_DEFAULTS).toEqual(['routines:due', 'habits:today']);
    const all = [TODAY_KEY, ...CALM_DEFAULTS];
    for (const key of CALM_DEFAULTS) {
      expect(isCalmVisible(key, layout(['a:x'], [], []))).toBe(false);
      expect(isCalmVisible(key, layout(['a:x'], [], []), all)).toBe(false);
      // pinned ones stay
      expect(isCalmVisible(key, layout([], [], [key]), all)).toBe(true);
      // the card at size s shows no groups: the cards come back
      expect(isCalmVisible(key, { ...layout([], [], []), sizes: { [TODAY_KEY]: 's' } }, all)).toBe(
        true,
      );
    }
  });

  it('shows "Heute dran" and "Heute geschafft" in every layout without the Heute card (QA round 7 H1, Ü12)', () => {
    for (const key of CALM_DEFAULTS)
      expect(isCalmVisible(key, layout(['a:x'], [], []), [...CALM_DEFAULTS, CALM_STAND_IN])).toBe(
        true,
      );
  });

  // B04 (round 5, person B): the Finanz-Fokus profile switches ToDos off, so the calm view was empty.
  it('lets the money month card stand in when there is no Heute card', () => {
    const saved = layout([], [], []);
    expect(isCalmVisible(CALM_STAND_IN, saved, [CALM_STAND_IN, 'finance:balance'])).toBe(true);
    expect(isCalmVisible('finance:balance', saved, [CALM_STAND_IN, 'finance:balance'])).toBe(false);
    expect(isCalmVisible(CALM_STAND_IN, saved, [TODAY_KEY, CALM_STAND_IN])).toBe(false);
  });
});

describe('home layout: the Heute card folds the calendar widgets', () => {
  it('leaves them out while the card is available', () => {
    const keys = withoutFolded(w(TODAY_KEY, 'calendar:next', 'calendar:today', 'todos:open')).map(
      (x) => x.key,
    );
    expect(keys).toEqual([TODAY_KEY, 'todos:open']);
    expect(FOLDED_INTO_TODAY).toEqual(['calendar:next', 'calendar:today']);
  });

  it('keeps them without the ToDos module, and keeps the stored choices for them', () => {
    expect(withoutFolded(w('calendar:next', 'calendar:today')).length).toBe(2);
    const stored = {
      order: ['calendar:today'],
      hidden: ['calendar:next'],
      sizes: { 'calendar:today': 's' },
    };
    expect(resolveLayout(stored, undefined)).toMatchObject(stored);
  });
});

describe('home layout: storage', () => {
  it('keeps two quick changes of the overview made at the same time', async () => {
    await resetLayout();
    await Promise.all([updateLayout({ dense: true }), updateLayout({ hidden: ['todos'] })]);
    const stored = await loadLayout();
    expect(stored.dense).toBe(true);
    expect(stored.hidden).toEqual(['todos']);
  });
});
