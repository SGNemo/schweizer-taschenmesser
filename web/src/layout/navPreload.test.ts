// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NavTree } from '@/core/modules/areas';

const budgetsPage = vi.fn(() => Promise.resolve({ default: () => null }));
const chatPage = vi.fn(() => Promise.resolve({ default: () => null }));
const preloadComponent = vi.fn((_loader: unknown) => Promise.resolve());

vi.mock('@/core/modules/available', () => ({
  availableManifests: () => [
    { id: 'budgets', routes: [{ path: '/budgets', component: budgetsPage }] },
    { id: 'chat', routes: [{ path: '/chat/*', component: chatPage }] },
  ],
}));
vi.mock('@/core/modules/lazy', () => ({
  preloadComponent: (loader: unknown) => preloadComponent(loader),
}));

const { loaderFor, navTarget, navTargets, preloadPath, preloadPathsWhenIdle } =
  await import('./navPreload');

const item = (to: string) => ({ to, label: to, icon: 'grid' as const });
const tree: NavTree = {
  favourites: [item('/chat')],
  areas: [
    { id: 'money', label: 'Geld', icon: 'wallet', to: '/geld', items: [item('/budgets')] },
    { id: 'knowledge', label: 'Wissen', icon: 'book', to: '/wissen', items: [item('/chat')] },
  ],
} as NavTree;

type Hooked = { __tmNoPreload?: boolean };

describe('side-bar preload', () => {
  beforeEach(() => {
    preloadComponent.mockClear();
    localStorage.clear();
  });
  afterEach(() => {
    delete (window as unknown as Hooked).__tmNoPreload;
    vi.useRealTimers();
  });

  it('finds the route code of a module path, a trailing /* included', () => {
    expect(loaderFor('/budgets')).toBe(budgetsPage);
    expect(loaderFor('/chat')).toBe(chatPage);
    expect(loaderFor('/settings')).toBeUndefined();
  });

  it('resolves an area icon of the rail to the module it opens', () => {
    expect(navTarget(tree, '/geld')).toBe('/budgets');
    expect(navTarget(tree, '/chat')).toBe('/chat');
  });

  it('lists every side-bar path once, favourites first', () => {
    expect(navTargets(tree)).toEqual(['/chat', '/budgets']);
  });

  it('starts loading the page code of a path, and nothing for a path without a module', () => {
    preloadPath('/budgets');
    preloadPath('/library');
    expect(preloadComponent.mock.calls).toEqual([[budgetsPage]]);
  });

  it('loads the side-bar paths in idle time, several per slot', () => {
    vi.useFakeTimers();
    const idle = vi.fn((cb: IdleRequestCallback) => setTimeout(cb, 10) as unknown as number);
    vi.stubGlobal('requestIdleCallback', idle);
    vi.stubGlobal('cancelIdleCallback', (id: number) => clearTimeout(id));
    const paths = Array.from({ length: 8 }, () => '/budgets');
    preloadPathsWhenIdle(paths);
    expect(preloadComponent).not.toHaveBeenCalled();
    vi.advanceTimersByTime(10);
    expect(preloadComponent).toHaveBeenCalledTimes(6);
    vi.advanceTimersByTime(10);
    expect(preloadComponent).toHaveBeenCalledTimes(8);
    expect(idle).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
  });

  it('stops when cancelled', () => {
    vi.useFakeTimers();
    vi.stubGlobal('requestIdleCallback', undefined);
    const cancel = preloadPathsWhenIdle(['/budgets']);
    cancel();
    vi.advanceTimersByTime(1000);
    expect(preloadComponent).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('loads nothing under the e2e hook that keeps page code away', () => {
    (window as unknown as Hooked).__tmNoPreload = true;
    preloadPath('/budgets');
    vi.useFakeTimers();
    preloadPathsWhenIdle(['/budgets']);
    vi.advanceTimersByTime(5000);
    expect(preloadComponent).not.toHaveBeenCalled();
  });
});
