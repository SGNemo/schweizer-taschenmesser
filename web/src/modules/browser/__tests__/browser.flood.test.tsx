// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, render } from '@testing-library/react';
import { Profiler } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setPlatform } from '@/core/platform';
import type { BrowserEvent } from '@/core/platform/browser';
import BrowserPage from '../routes/BrowserPage';
import { useBrowserTabs } from '../tabsStore';
import { desktopPlatform, openTab, resetTabs, settle, stubDom, tick } from './harness';

/**
 * Guard for the page's render budget: events of a page that only change counters (`seen`, `blocked`)
 * must not commit the page at all, a tab switch sends one `show`, an open one `configure`.
 */
async function mount() {
  const native = desktopPlatform();
  const commits: number[] = [];
  render(
    <MemoryRouter initialEntries={['/browser']}>
      <Profiler id="browser" onRender={() => commits.push(1)}>
        <BrowserPage />
      </Profiler>
    </MemoryRouter>,
  );
  await settle(20);
  return { native, commits };
}

describe('browser page render budget', () => {
  beforeEach(() => {
    stubDom();
    resetTabs();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    setPlatform(undefined);
  });

  it('500 seen/blocked events commit the page zero times', async () => {
    const { native, commits } = await mount();
    const id = await openTab('https://page.example.org/');
    await act(async () => native.send(id, { event: 'loading', tab: id, loading: false }));
    await settle(5);
    const c0 = commits.length;
    const calls0 = native.calls.length;
    await act(async () => {
      for (let i = 0; i < 500; i++) {
        native.send(id, {
          event: i < 200 ? 'seen' : 'blocked',
          tab: id,
          host: i < 200 ? `h${i}.example.net` : 'ads.example.net',
        } as BrowserEvent);
        // Like IPC messages: separate tasks, yielding now and then to keep the test fast.
        if (i % 10 === 0) await tick();
      }
      // `blocked`/`seen` are applied once per animation frame: let the last frame run.
      await new Promise<void>((r) => setTimeout(r, 50));
    });
    const tab = useBrowserTabs.getState().tabs[0]!;
    expect(tab.blocked).toBe(300);
    expect(tab.hosts.length).toBeGreaterThan(0);
    expect(commits.length - c0).toBe(0);
    expect(native.calls.slice(calls0)).toEqual([]);
  });

  it('one tab switch sends one show; opening a tab configures the native side once', async () => {
    const { native } = await mount();
    const configures = () => native.calls.filter((c) => c === 'configure').length;
    expect(configures()).toBe(1); // once after settings and rules loaded
    const a = await openTab('https://one.example.org/');
    const b = await openTab('https://two.example.org/');
    expect(configures()).toBe(1); // opening tabs never reconfigures
    expect(native.calls.filter((c) => c.startsWith('open:'))).toEqual([`open:${a}`, `open:${b}`]);
    const k = native.calls.length;
    await act(async () => {
      useBrowserTabs.getState().setActive(a);
      for (let i = 0; i < 10; i++) await tick();
    });
    expect(native.calls.slice(k)).toEqual([`show:${a}`]);
    const k2 = native.calls.length;
    await act(async () => {
      useBrowserTabs.getState().setActive(b);
      for (let i = 0; i < 10; i++) await tick();
    });
    expect(native.calls.slice(k2)).toEqual([`show:${b}`]);
  });
});
