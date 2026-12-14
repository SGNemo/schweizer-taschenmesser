// @vitest-environment jsdom
/** Package 8 (living scenes): the signs Wochenlast, Downloads, Vorräte – drawing, rule 3, contrast, cost, off. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useUiStore } from '@/stores/ui';
import { pictureCost, SIGN_CEILING, withinCeiling } from '../budget';
import { CardSign } from '../CardSign';
import { resetPictureVars } from '../usePictureVars';
import { arrowBand } from './arrowBand';
import { shelf } from './shelf';
import type { SignValue } from './types';
import { weekBars } from './weekBars';

const live = vi.hoisted(() => ({
  planner: { sign: [0.5, 1, 0, 0.2, 0.9, 0, 0, 2] } as unknown,
  downloads: { sign: 0.4 } as unknown,
  pantry: { sign: [3, 2, 0] } as unknown,
}));
vi.mock('@/modules/planner/picture', () => ({ default: () => live.planner }));
vi.mock('@/modules/downloads/picture', () => ({ default: () => live.downloads }));
vi.mock('@/modules/pantry/picture', () => ({ default: () => live.pantry }));
vi.mock('@/core/modules/available', async () => {
  const [p, d, s] = await Promise.all([
    import('@/modules/planner/manifest'),
    import('@/modules/downloads/manifest'),
    import('@/modules/pantry/manifest'),
  ]);
  return { availableManifests: () => [p.default, d.default, s.default] };
});

const draw = (render: (v: SignValue) => unknown, v: SignValue) => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(render(v) as never);
  const count = (part: string) => host.querySelectorAll(`[data-part="${part}"]`).length;
  return { host, count, markup: host.innerHTML };
};

describe('Wochenlast (weekBars): seven bars, today a dot', () => {
  it.each([
    // [loads + today, bars, stubs, today's dot]
    [[0.5, 1, 0, 0.2, 0.9, 0, 0.05, 2], 4, 3, 1],
    [[1, 1, 1, 1, 1, 1, 1, 0], 7, 0, 1],
    [[0, 0, 0, 0, 0, 0, 0, 6], 0, 7, 1],
    [[3, 2, 9, 9, 9, 9, 9, 3], 7, 0, 1],
  ] as const)('%j → %i bars, %i stubs, %i dot', (v, bars, stubs, dot) => {
    const d = draw(weekBars.render, v);
    expect(d.count('bar')).toBe(bars);
    expect(d.count('stub')).toBe(stubs);
    expect(d.count('today')).toBe(dot);
  });
  it('caps an overrun at a full bar and puts the dot under today', () => {
    const d = draw(weekBars.render, [5, 0, 0, 0, 0, 0, 0, 4]);
    expect(d.host.querySelector('[data-part="bar"]')!.getAttribute('height')).toBe('21');
    expect(d.host.querySelector('[data-part="today"]')!.getAttribute('cx')).toBe('19.7');
  });
  it('draws the empty week for null (seven stubs, no dot)', () => {
    const d = draw(weekBars.render, null);
    expect(d.count('stub')).toBe(7);
    expect(d.count('today')).toBe(0);
  });
});

describe('Downloads (arrowBand): the band fills from the left', () => {
  it.each([
    [null, 1, 0],
    [0, 1, 0],
    [0.4, 1, 1],
    [1, 1, 1],
  ] as const)('%j → %i track, %i fill', (v, track, fill) => {
    const d = draw(arrowBand.render, v);
    expect(d.count('track')).toBe(track);
    expect(d.count('fill')).toBe(fill);
  });
  it('the fill grows with the share and reaches the tip at 1', () => {
    expect(
      draw(arrowBand.render, 0.5).host.querySelector('[data-part="fill"]')!.getAttribute('d'),
    ).toBe('M2,10.5H16V21.5H2Z');
    expect(
      draw(arrowBand.render, 1).host.querySelector('[data-part="fill"]')!.getAttribute('d'),
    ).toBe('M2,10.5H24L30,16V16L24,21.5H2Z');
  });
});

describe('Vorräte (shelf): three boards, 0–3 jars', () => {
  it.each([
    [[3, 2, 0], 5, 2, 1],
    [[0, 0, 0], 0, 0, 3],
    [[3, 3, 3], 9, 3, 0],
    [[7, -1, 1.4], 4, 2, 1],
    [null, 0, 0, 3],
  ] as const)('%j → %i jars, %i boards, %i empty boards', (v, jars, boards, empty) => {
    const d = draw(shelf.render, v);
    expect(d.count('jar')).toBe(jars);
    expect(d.count('lid')).toBe(jars);
    expect(d.count('board')).toBe(boards);
    expect(d.count('board-empty')).toBe(empty);
  });
});

describe('every sign of the package', () => {
  const states: [string, (v: SignValue) => unknown, SignValue[]][] = [
    [
      'weekBars',
      weekBars.render,
      [null, [0, 0, 0, 0, 0, 0, 0, 0], [1, 1, 1, 1, 1, 1, 1, 6], [0.3, 0.7, 2, 0, 0.1, 0.5, 1, 3]],
    ],
    ['arrowBand', arrowBand.render, [null, 0, 0.01, 0.5, 0.81, 1]],
    ['shelf', shelf.render, [null, [0, 0, 0], [1, 2, 3], [3, 3, 3]]],
  ];
  it.each(states)('%s stays under the ceiling (≤ 24 elements) in every state', (_, r, vs) => {
    for (const v of vs) {
      const cost = pictureCost(renderToStaticMarkup(r(v) as never));
      expect(withinCeiling(cost, SIGN_CEILING), JSON.stringify({ v, cost })).toBe(true);
    }
  });
  it.each(states)('%s: one hue, nothing red, never a gap marker (rule 3)', (_, r, vs) => {
    for (const v of vs) {
      const { markup, host } = draw(r, v);
      // only the module hue (currentColor) or nothing: no fixed colour, no danger token, no second tone
      expect(markup).not.toMatch(/#[0-9a-f]{3,8}\b|danger|red|rgb|--hue-/i);
      for (const el of host.querySelectorAll('svg *')) {
        for (const a of ['fill', 'stroke']) {
          const c = el.getAttribute(a);
          if (c) expect(['currentColor', 'none'], `${a}=${c}`).toContain(c);
        }
      }
      expect(host.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
      expect(markup).not.toMatch(/<text|dasharray/);
    }
  });
  it('the number of slots never changes with the data (seven days, one band, three boards)', () => {
    for (const v of states[0]![2]) {
      const d = draw(weekBars.render, v);
      expect(d.count('bar') + d.count('stub')).toBe(7);
    }
    for (const v of states[1]![2]) expect(draw(arrowBand.render, v).count('track')).toBe(1);
    for (const v of states[2]![2]) {
      const d = draw(shelf.render, v);
      expect(d.count('board') + d.count('board-empty')).toBe(3);
    }
  });
});

describe("the kit's .sign draws every sign in the card's module hue", () => {
  it('colours .sign from --module-color (not an unset --hue, which fell back to the text ink)', () => {
    const css = readFileSync(resolve(__dirname, '../scene.module.css'), 'utf8');
    const rule = /\.sign\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toMatch(/color:\s*var\(--module-color/);
    expect(rule).not.toMatch(/--hue\b/);
  });
});

describe('contrast: the hue against the card, light, dark and "Ruhig" (A11Y §3, ≥ 3:1)', () => {
  const css = readFileSync(resolve(__dirname, '../../tokens.css'), 'utf8');
  const block = (header: string): Record<string, string> => {
    const start = css.indexOf(header);
    if (start < 0) throw new Error(`block not found: ${header}`);
    const close = css.indexOf('}', css.indexOf('{', start));
    const out: Record<string, string> = {};
    for (const m of css
      .slice(css.indexOf('{', start) + 1, close)
      .matchAll(/(--[\w-]+):\s*([^;]+);/g))
      out[m[1]!] = m[2]!.trim();
    return out;
  };
  const lum = (hex: string) => {
    const [r, g, b] = hex
      .replace('#', '')
      .match(/../g)!
      .map((h) => parseInt(h, 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const ratio = (a: string, b: string) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi! + 0.05) / (lo! + 0.05);
  };
  const light = block(':root {\n  --font-sans');
  const dark = block(":root[data-theme='dark']");
  it.each(['indigo', 'cobalt', 'fern'])('--mod-%s', (hue) => {
    for (const [name, th] of [
      ['light', light],
      ['dark', dark],
    ] as const) {
      const card = th['--surface-raised']!;
      expect(ratio(th[`--mod-${hue}`]!, card), `${hue} ${name}`).toBeGreaterThanOrEqual(3);
      expect(ratio(th['--calm-ink']!, card), `calm ${name}`).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('in the card head (CardSign with the real manifests)', () => {
  beforeEach(() => {
    resetPictureVars();
    act(() => useUiStore.getState().setPictures('playful'));
    for (const id of ['planner', 'downloads', 'pantry'])
      act(() => useUiStore.getState().setPictureShown(id, true));
  });
  afterEach(cleanup);
  it.each([
    ['planner:week', 'weekBars'],
    ['downloads:running', 'arrowBand'],
    ['pantry:expiring', 'shelf'],
  ])('%s draws %s, under "Aufgeräumt" the old mark', async (key, sign) => {
    render(<CardSign widgetKey={key} fallback={<span data-testid="mark" />} />);
    const el = await screen.findByTestId('card-sign');
    expect(el.dataset.sign).toBe(sign);
    expect(el.querySelector(`[data-sign-drawing="${sign}"]`)).not.toBeNull();
    expect(el.getAttribute('aria-hidden')).toBe('true');
    act(() => useUiStore.getState().setPictures('tidy'));
    await waitFor(() => expect(screen.getByTestId('mark')).toBeInTheDocument());
    expect(screen.queryByTestId('card-sign')).toBeNull();
  });
  it('"Bild zeigen" off keeps the mark; nothing to show (null) keeps it too', async () => {
    act(() => useUiStore.getState().setPictureShown('pantry', false));
    render(<CardSign widgetKey="pantry:expiring" fallback={<span data-testid="mark" />} />);
    expect(await screen.findByTestId('mark')).toBeInTheDocument();
    cleanup();
    live.planner = null;
    render(<CardSign widgetKey="planner:week" fallback={<span data-testid="mark" />} />);
    await waitFor(() => expect(screen.getByTestId('mark')).toBeInTheDocument());
    expect(screen.queryByTestId('card-sign')).toBeNull();
  });
});
