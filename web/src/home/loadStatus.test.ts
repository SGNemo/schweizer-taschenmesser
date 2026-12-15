// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setHeld } from './masonry';
import { LOAD_ANNOUNCE_MS, useLoadStatus } from './loadStatus';

/** A grid with one card (shell + body) per mark set. */
function grid(...marks: string[][]): HTMLElement {
  const el = document.createElement('div');
  for (const set of marks) {
    const card = document.createElement('div');
    card.setAttribute('data-testid', 'widget-x');
    card.innerHTML = '<div data-card-body></div>';
    for (const m of set) card.setAttribute(m, '');
    el.append(card);
  }
  document.body.append(el);
  return el;
}

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('overview load status (WCAG 4.1.3, P5c)', () => {
  it('a fast start says nothing, then or later', async () => {
    vi.useFakeTimers();
    const g = grid(['data-wait']);
    const { result } = renderHook(() => useLoadStatus(g));
    expect(result.current).toBe('quiet');
    // released within the delay
    g.firstElementChild!.removeAttribute('data-wait');
    act(() => vi.advanceTimersByTime(LOAD_ANNOUNCE_MS));
    expect(result.current).toBe('quiet');
    // a card that mounts and waits later (another view) says nothing either
    const late = document.createElement('div');
    late.setAttribute('data-wait', '');
    await act(async () => {
      g.append(late);
      vi.advanceTimersByTime(LOAD_ANNOUNCE_MS * 3);
      await Promise.resolve();
    });
    expect(result.current).toBe('quiet');
  });

  it('cards still waiting after 1 s: loading; once none waits: loaded, and it stays', async () => {
    vi.useFakeTimers();
    const g = grid(['data-wait'], ['data-placeholder'], []);
    const { result } = renderHook(() => useLoadStatus(g));
    act(() => vi.advanceTimersByTime(LOAD_ANNOUNCE_MS - 1));
    expect(result.current).toBe('quiet');
    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBe('loading');
    // the first card is released still loading, the placeholder's card mounts: still loading
    await act(async () => {
      const [first, second] = Array.from(g.children);
      first!.removeAttribute('data-wait');
      first!.setAttribute('data-loading', '');
      second!.removeAttribute('data-placeholder');
      await Promise.resolve();
    });
    expect(result.current).toBe('loading');
    await act(async () => {
      g.firstElementChild!.removeAttribute('data-loading');
      await Promise.resolve();
    });
    expect(result.current).toBe('loaded');
    // a card that waits again later changes nothing (no flood)
    await act(async () => {
      g.firstElementChild!.setAttribute('data-wait', '');
      vi.advanceTimersByTime(LOAD_ANNOUNCE_MS * 2);
      await Promise.resolve();
    });
    expect(result.current).toBe('loaded');
  });

  it('a held grid (`data-hold`, no card waiting yet) at 1 s: loading; released with its cards built: loaded', async () => {
    vi.useFakeTimers();
    const g = grid([]);
    g.setAttribute('data-hold', 'unknown');
    const { result } = renderHook(() => useLoadStatus(g));
    act(() => vi.advanceTimersByTime(LOAD_ANNOUNCE_MS));
    expect(result.current).toBe('loading');
    // released: the grid's own attribute change is seen
    await act(async () => {
      g.removeAttribute('data-hold');
      await Promise.resolve();
    });
    expect(result.current).toBe('loaded');
  });

  it('a grid released within the delay stays quiet (a fast start)', () => {
    vi.useFakeTimers();
    const g = grid([]);
    g.setAttribute('data-hold', '');
    const { result } = renderHook(() => useLoadStatus(g));
    g.removeAttribute('data-hold');
    act(() => vi.advanceTimersByTime(LOAD_ANNOUNCE_MS));
    expect(result.current).toBe('quiet');
  });

  it('a held card is aria-busy exactly while its body is inert', () => {
    const g = grid([]);
    const card = g.firstElementChild as HTMLElement;
    const body = card.querySelector('[data-card-body]')!;
    setHeld(card, 'data-wait', true);
    expect(card.getAttribute('aria-busy')).toBe('true');
    expect(body.hasAttribute('inert')).toBe(true);
    // released still loading: both stay without a gap
    setHeld(card, 'data-loading', true);
    setHeld(card, 'data-wait', false);
    expect(card.getAttribute('aria-busy')).toBe('true');
    expect(body.hasAttribute('inert')).toBe(true);
    setHeld(card, 'data-loading', false);
    expect(card.hasAttribute('aria-busy')).toBe(false);
    expect(body.hasAttribute('inert')).toBe(false);
  });
});
