// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NavTree } from '@/core/modules/areas';

const budgetsPage = vi.fn(() => Promise.resolve({ default: () => null }));
const chatPage = vi.fn(() => Promise.resolve({ default: () => null }));
const chatView = vi.fn(() => Promise.resolve());
const preloadOverview = vi.fn(() => Promise.resolve());
const preloadComponent = vi.fn((loader: unknown) =>
  // The chat's route entry is thin: its default export loads the chat view itself (`lazyOnline`).
  Promise.resolve(
    loader === chatPage ? { default: { preload: chatView } } : { default: () => null },
  ),
);

vi.mock('@/core/modules/available', () => ({
  availableManifests: () => [
    { id: 'budgets', routes: [{ path: '/budgets', component: budgetsPage }] },
    { id: 'chat', routes: [{ path: '/chat/*', component: chatPage }] },
  ],
}));
vi.mock('@/core/modules/lazy', () => ({
  preloadComponent: (loader: unknown) => preloadComponent(loader),
}));

vi.mock('@/home/preload', () => ({ preloadOverview: () => preloadOverview() }));

const { OVERVIEW, loaderFor, navTarget, navTargets, preloadPath, preloadPathsWhenIdle } =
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
    preloadOverview.mockClear();
    chatView.mockClear();
    localStorage.clear();
  });
  afterEach(() => {
    delete (window as unknown as Hooked).__tmNoPreload;
    vi.restoreAllMocks();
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
    void preloadPath('/budgets');
    void preloadPath('/library');
    expect(preloadComponent.mock.calls).toEqual([[budgetsPage]]);
  });

  it('loads the inner part of a thin route entry only when asked (a link about to be opened)', async () => {
    await preloadPath('/chat');
    expect(chatView).not.toHaveBeenCalled();
    await preloadPath('/chat', true);
    expect(chatView).toHaveBeenCalledOnce();
  });

  it('leaves the inner part alone offline (a failed import would stick until a reload)', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await preloadPath('/chat', true);
    expect(chatView).not.toHaveBeenCalled();
  });

  it('loads the side-bar paths in idle time, three at a time, the next wave once the last one arrived', async () => {
    vi.useFakeTimers();
    const idle = vi.fn((cb: IdleRequestCallback) => setTimeout(cb, 10) as unknown as number);
    vi.stubGlobal('requestIdleCallback', idle);
    vi.stubGlobal('cancelIdleCallback', (id: number) => clearTimeout(id));
    preloadPathsWhenIdle(['/budgets', '/chat', '/budgets', '/chat', '/budgets']);
    expect(preloadComponent).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(10);
    expect(preloadComponent).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(10);
    expect(preloadComponent).toHaveBeenCalledTimes(5);
    expect(idle).toHaveBeenCalledTimes(2);
    // Never the chat view in the batch: it stays out of the precache until someone opens the chat.
    expect(chatView).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('waits while a region of the page is busy loading, and goes anyway after 5 s', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('requestIdleCallback', undefined);
    const busy = document.createElement('div');
    busy.setAttribute('aria-busy', 'true');
    document.body.append(busy);
    preloadPathsWhenIdle(['/budgets']);
    await vi.advanceTimersByTimeAsync(1200);
    expect(preloadComponent).not.toHaveBeenCalled();
    busy.setAttribute('aria-busy', 'false');
    await vi.advanceTimersByTimeAsync(300);
    expect(preloadComponent).toHaveBeenCalledOnce();

    preloadComponent.mockClear();
    busy.setAttribute('aria-busy', 'true');
    preloadPathsWhenIdle(['/budgets']);
    await vi.advanceTimersByTimeAsync(4800);
    expect(preloadComponent).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(600);
    expect(preloadComponent).toHaveBeenCalledOnce();
    busy.remove();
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

  it('loads the overview through its own preload, not through a route loader', async () => {
    await preloadPath(OVERVIEW);
    expect(preloadOverview).toHaveBeenCalledOnce();
    expect(preloadComponent).not.toHaveBeenCalled();
    preloadOverview.mockClear();
    (window as unknown as Hooked).__tmNoPreload = true;
    await preloadPath(OVERVIEW);
    expect(preloadOverview).not.toHaveBeenCalled();
  });

  it('loads nothing under the e2e hook that keeps page code away', () => {
    (window as unknown as Hooked).__tmNoPreload = true;
    void preloadPath('/budgets');
    vi.useFakeTimers();
    preloadPathsWhenIdle(['/budgets']);
    vi.advanceTimersByTime(5000);
    expect(preloadComponent).not.toHaveBeenCalled();
  });
});
