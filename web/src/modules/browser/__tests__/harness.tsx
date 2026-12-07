import { act, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { setPlatform } from '@/core/platform';
import type { BrowserEvent } from '@/core/platform/browser';
import { createWebPlatform } from '@/core/platform/web';
import BrowserPage from '../routes/BrowserPage';
import { useBrowserTabs } from '../tabsStore';

/** Shared setup of the browser page tests: fake native tabs that record their calls. */

export const tick = () => new Promise<void>((r) => setTimeout(r, 0));
export const settle = (n = 10) =>
  act(async () => {
    for (let i = 0; i < n; i++) await tick();
  });

class RO {
  observe() {}
  unobserve() {}
  disconnect() {}
}

/** ResizeObserver and `matchMedia` (phone = the narrow-window query matches) for jsdom. */
export function stubDom(phone = false) {
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = RO;
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: phone && query.includes('max-width'),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

export function resetTabs() {
  useBrowserTabs.setState({ tabs: [], activeId: null, lastClosed: null, offer: null });
}

/** Desktop platform with recording fake tabs; `send` pushes an event of the last opened tab. */
export function desktopPlatform() {
  const calls: string[] = [];
  const opened: string[] = [];
  const emitters = new Map<number, (e: BrowserEvent) => void>();
  const web = createWebPlatform();
  setPlatform({
    ...web,
    browser: {
      ...web.browser,
      supported: true,
      open: (o, onEvent) => {
        calls.push(`open:${o.tab}`);
        opened.push(o.url);
        emitters.set(o.tab, onEvent);
        return Promise.resolve();
      },
      navigate: () => Promise.resolve(),
      show: (tab) => {
        calls.push(`show:${tab}`);
        return Promise.resolve([]);
      },
      configure: () => {
        calls.push('configure');
        return Promise.resolve();
      },
      close: () => Promise.resolve(),
    },
  });
  return {
    calls,
    opened,
    send: (tab: number, e: BrowserEvent) => emitters.get(tab)?.(e),
  };
}

export async function renderPage() {
  const view = render(
    <MemoryRouter initialEntries={['/browser']}>
      <BrowserPage />
    </MemoryRouter>,
  );
  await settle(20);
  return view;
}

/** A tab with a page open (through the store, as the address field would). */
export async function openTab(url: string, isPrivate = false): Promise<number> {
  const id = useBrowserTabs.getState().newTab(isPrivate);
  await act(async () => {
    await useBrowserTabs.getState().go(id, url);
    for (let i = 0; i < 10; i++) await tick();
  });
  return id;
}
