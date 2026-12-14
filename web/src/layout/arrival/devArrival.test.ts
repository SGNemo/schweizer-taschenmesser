// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as DevArrival from './devArrival';

type Mod = typeof DevArrival;
const KEY = 'nemo-dev-arrival';

/** A fresh module (and so a fresh store) per call: the store caches its first read. */
async function load(): Promise<Mod> {
  vi.resetModules();
  return import('./devArrival');
}
const rootStyle = () => document.documentElement.style;

describe('dev arrival store (Seitenwechsel)', () => {
  beforeEach(() => {
    localStorage.clear();
    rootStyle().removeProperty('--page-arrive-dur');
    rootStyle().removeProperty('--page-arrive-ease');
  });

  it('defaults to linear120 with the hold on when nothing is stored', async () => {
    const m = await load();
    expect(m.getSnapshot()).toEqual({ fade: 'linear120', hold: true });
    expect(m.devHoldOff()).toBe(false);
  });

  it.each(['not json{', '"str"', '{"fade":"bogus","hold":"yes"}', '42'])(
    'falls back to the default for garbage %s',
    async (garbage) => {
      localStorage.setItem(KEY, garbage);
      const m = await load();
      expect(m.getSnapshot()).toEqual({ fade: 'linear120', hold: true });
    },
  );

  it('sets the CSS variables per fade and linear120 removes them', async () => {
    const m = await load();
    m.setDevArrival({ fade: 'out60' });
    expect(rootStyle().getPropertyValue('--page-arrive-dur')).toBe('calc(var(--dur-fast) / 2)');
    expect(rootStyle().getPropertyValue('--page-arrive-ease')).toBe('var(--ease-out)');
    m.setDevArrival({ fade: 'none' });
    expect(rootStyle().getPropertyValue('--page-arrive-dur')).toBe('0ms');
    expect(rootStyle().getPropertyValue('--page-arrive-ease')).toBe('');
    m.setDevArrival({ fade: 'linear120' });
    expect(rootStyle().getPropertyValue('--page-arrive-dur')).toBe('');
    expect(rootStyle().getPropertyValue('--page-arrive-ease')).toBe('');
  });

  it('keeps the stored value across a re-read and applies it at boot', async () => {
    const m1 = await load();
    m1.setDevArrival({ fade: 'none', hold: false });
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ fade: 'none', hold: false });
    rootStyle().removeProperty('--page-arrive-dur');
    const m2 = await load();
    expect(m2.getSnapshot()).toEqual({ fade: 'none', hold: false });
    expect(m2.devHoldOff()).toBe(true);
    m2.applyStoredArrival();
    expect(rootStyle().getPropertyValue('--page-arrive-dur')).toBe('0ms');
  });

  it('notifies subscribers on change until they unsubscribe', async () => {
    const m = await load();
    const listener = vi.fn();
    const off = m.subscribe(listener);
    m.setDevArrival({ hold: false });
    expect(listener).toHaveBeenCalledTimes(1);
    off();
    m.setDevArrival({ hold: true });
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
