// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, render, screen } from '@testing-library/react';
import { Profiler } from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { setPlatform } from '@/core/platform';
import type { BrowserEvent } from '@/core/platform/browser';
import { createWebPlatform } from '@/core/platform/web';
import BrowserPage from '@/modules/browser/routes/BrowserPage';
import { useBrowserTabs } from '@/modules/browser/tabsStore';

class RO {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = RO;

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

async function setup() {
  let send: (e: BrowserEvent) => void = () => undefined;
  const calls: string[] = [];
  const web = createWebPlatform();
  setPlatform({
    ...web,
    browser: {
      ...web.browser,
      supported: true,
      open: (o, onEvent) => {
        calls.push(`open:${o.tab}`);
        send = onEvent;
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
  const commits: number[] = [];
  render(
    <MemoryRouter initialEntries={['/browser']}>
      <Profiler id="browser" onRender={(_id, _phase, actual) => commits.push(actual)}>
        <BrowserPage />
      </Profiler>
    </MemoryRouter>,
  );
  await act(async () => {
    for (let i = 0; i < 20; i++) await tick();
  });
  const id = useBrowserTabs.getState().newTab();
  await act(async () => {
    await useBrowserTabs.getState().go(id, 'https://page.example.org/');
    for (let i = 0; i < 20; i++) await tick();
  });
  await screen.findByRole('button', { name: /page\.example\.org/ });
  return { id, send: (e: BrowserEvent) => send(e), commits, calls };
}

const sum = (a: number[]) => Math.round(a.reduce((x, y) => x + y, 0) * 10) / 10;

describe('event flood (200 seen + 300 blocked)', () => {
  for (const mode of ['one task each (like IPC messages)', 'one synchronous burst'] as const)
    it(mode, async () => {
      useBrowserTabs.setState({ tabs: [], activeId: null });
      const { id, send, commits, calls } = await setup();
      const c0 = commits.length;
      const k0 = calls.length;
      const t0 = performance.now();
      await act(async () => {
        const events: BrowserEvent[] = [];
        for (let i = 0; i < 200; i++) events.push({ event: 'seen', tab: id, host: `h${i}.example.net` });
        for (let i = 0; i < 300; i++) events.push({ event: 'blocked', tab: id, host: 'ads.example.net' });
        if (mode === 'one synchronous burst') {
          for (const e of events) send(e);
          await tick();
        } else
          for (const e of events) {
            send(e);
            await tick();
          }
        // `blocked`/`seen` are applied once per animation frame: let the last frame run
        await new Promise<void>((r) => setTimeout(r, 50));
      });
      const wall = performance.now() - t0;
      const flood = commits.slice(c0);
      const tab = useBrowserTabs.getState().tabs[0]!;
      console.log(
        JSON.stringify({
          mode,
          events: 500,
          commits: flood.length,
          actualDurationSumMs: sum(flood),
          actualDurationMaxMs: Math.round(Math.max(0, ...flood) * 10) / 10,
          wallMs: Math.round(wall),
          nativeCallsDuringFlood: calls.slice(k0),
          hosts: tab.hosts.length,
          blocked: tab.blocked,
        }),
      );
      expect(tab.blocked).toBe(300);
    });
});

describe('renders per store change', () => {
  it('mount, one tab switch, one setBounds, one navigation', async () => {
    useBrowserTabs.setState({ tabs: [], activeId: null });
    const { id, send, commits, calls } = await setup();
    const out: Record<string, unknown> = { commitsSetupIncludingMountAndFirstOpen: commits.length, callsSetup: [...calls] };
    let c = commits.length;
    let k = calls.length;
    const id2 = useBrowserTabs.getState().newTab();
    await act(async () => {
      await useBrowserTabs.getState().go(id2, 'https://two.example.org/');
      for (let i = 0; i < 10; i++) await tick();
    });
    c = commits.length;
    k = calls.length;
    await act(async () => {
      useBrowserTabs.getState().setActive(id);
      for (let i = 0; i < 10; i++) await tick();
    });
    out.switchCommits = commits.length - c;
    out.switchCalls = calls.slice(k);
    c = commits.length;
    await act(async () => {
      useBrowserTabs.getState().setBounds({ x: 0, y: 0, width: 801, height: 600 });
      await tick();
    });
    out.setBoundsCommits = commits.length - c;
    c = commits.length;
    k = calls.length;
    await act(async () => {
      for (const e of [
        { event: 'loading', tab: id, loading: true },
        { event: 'url', tab: id, url: 'https://three.example.org/' },
        { event: 'title', tab: id, title: 'Drei' },
        { event: 'seen', tab: id, host: 'cdn.example.net' },
        { event: 'loading', tab: id, loading: false },
      ] as BrowserEvent[]) {
        send(e);
        await tick();
      }
      for (let i = 0; i < 20; i++) await tick();
      await new Promise<void>((r) => setTimeout(r, 50));
    });
    out.navigationEventCommits = commits.length - c;
    console.log(JSON.stringify(out));
  });
});
