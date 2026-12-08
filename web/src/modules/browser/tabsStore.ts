import { create } from 'zustand';
import { getPlatform } from '@/core/platform';
import type { BrowserBounds, BrowserEvent } from '@/core/platform/browser';
import { getSettings } from '@/core/settings/settings';
import { useUiStore } from '@/stores/ui';
import { isWebUrl } from './lib/urlPolicy';
import { historyRepo } from './repo';
import { settings } from './settings';
import { tBrowser } from '@/strings.browser';

export interface Tab {
  id: number;
  url: string;
  title: string;
  loading: boolean;
  isPrivate: boolean;
  zoom: number;
  /** The native webview exists (a fresh tab shows the start page until the first address). */
  opened: boolean;
  /** A plain-HTTP address waiting for the user's decision. */
  held: string | null;
  /** Opening or navigating failed: the frame shows why instead of an empty area (no webview is shown). */
  error: OpenFailure | null;
  blocked: number;
  /** Third-party hosts this page talked to. */
  hosts: string[];
}

interface TabsState {
  tabs: Tab[];
  activeId: number | null;
  bounds: BrowserBounds;
  /** Sites (host) where the blocker is paused; lives for the session only. */
  pausedHosts: string[];
  /**
   * A page's download per tab, waiting for the user's click: the bar shows the shown tab's one only, so a tab in the
   * background never puts its file under a click on another (council L1); closing the tab forgets it.
   */
  offers: Record<number, string>;
  newTab(isPrivate?: boolean): number;
  setActive(id: number): void;
  setBounds(bounds: BrowserBounds): void;
  /** Open `url` in the tab: creates the webview on first use, otherwise navigates. `allowHttp` = user confirmed. */
  go(id: number, url: string, allowHttp?: boolean): Promise<void>;
  closeTab(id: number): Promise<void>;
  /**
   * The page of the tab closed last in this session (never a private one, memory only): the start view offers it as
   * "Tab neu öffnen". "Daten löschen" forgets it.
   */
  lastClosed: { url: string; title: string } | null;
  /** The start view reopened it (or the user cleared the data). */
  forgetClosed(): void;
  closeAll(): Promise<void>;
  zoomBy(id: number, delta: number | 'reset'): Promise<void>;
  togglePause(host: string): void;
  dismissHeld(id: number): void;
  /** The native side reported these tabs' webviews as gone: the frame offers "Tab neu öffnen". */
  markLost(ids: number[]): void;
  dismissOffer(tab: number): void;
}

/** Why a tab could not load; only a kind, never the raw native error (it could carry the address). */
export type OpenFailure = 'timeout' | 'address' | 'native' | 'gone';

/** How long creating a tab's webview may take before the frame gives up and says so. */
export const OPEN_TIMEOUT_MS = 15_000;
/** Third-party hosts listed per tab at most (B1; `MAX_SEEN_HOSTS` in `src-tauri/src/browser.rs`). */
export const MAX_HOSTS = 200;

function failureOf(err: unknown): OpenFailure {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg === 'timeout') return 'timeout';
  return msg === 'url' || msg === 'scheme' ? 'address' : 'native';
}

/** Rejects with `timeout` when the native side does not answer: a hung call must never keep the frame empty. */
function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    p.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e: unknown) => {
        clearTimeout(timer);
        reject(e instanceof Error ? e : new Error(String(e)));
      },
    );
  });
}

let counter = 0;
/** Last history row per tab, so the title that arrives after the address lands on the same row. */
const lastHistory = new Map<number, { id: string; url: string }>();
/**
 * History writes of one tab run strictly one after the other: a title waits for the row of its
 * address (the settings read and the row create of `remember` are async).
 */
const historyQueue = new Map<number, Promise<void>>();

function enqueueHistory(id: number, job: () => Promise<void>): void {
  const next = (historyQueue.get(id) ?? Promise.resolve()).then(job).catch(() => undefined);
  historyQueue.set(id, next);
}

const blank = (id: number, isPrivate: boolean): Tab => ({
  id,
  url: '',
  title: '',
  loading: false,
  isPrivate,
  zoom: 1,
  opened: false,
  held: null,
  error: null,
  blocked: 0,
  hosts: [],
});

function patch(id: number, p: Partial<Tab>): void {
  useBrowserTabs.setState((s) => ({ tabs: s.tabs.map((x) => (x.id === id ? { ...x, ...p } : x)) }));
}

async function remember(tab: Tab, url: string): Promise<void> {
  const prefs = await getSettings('module.browser', settings.schema, settings.defaults);
  if (!(prefs as { history?: boolean }).history || tab.isPrivate || !isWebUrl(url)) return;
  const last = lastHistory.get(tab.id);
  if (last?.url === url) return;
  const row = await historyRepo.create({ title: '', url });
  lastHistory.set(tab.id, { id: row.id, url });
}

/** Writes the title to the history row of `url` (the tab's address when the title arrived), if there is one. */
async function rememberTitle(id: number, url: string, title: string): Promise<void> {
  const last = lastHistory.get(id);
  if (last && last.url === url) await historyRepo.update(last.id, { title });
}

/**
 * `blocked` and `seen` arrive in floods (one per request of a page): they are collected per tab and
 * applied in one store update per animation frame. Counts stay exact; a navigation or closing the
 * tab drops what was collected for the page before.
 */
interface PendingCounts {
  blocked: number;
  hosts: Set<string>;
}
const pending = new Map<number, PendingCounts>();
let cancelFrame: (() => void) | null = null;

function pendingFor(id: number): PendingCounts {
  let p = pending.get(id);
  if (!p) pending.set(id, (p = { blocked: 0, hosts: new Set() }));
  return p;
}

function scheduleFlush(): void {
  if (cancelFrame) return;
  const run = () => {
    cancelFrame = null;
    flushTabEvents();
  };
  if (typeof requestAnimationFrame === 'function') {
    const handle = requestAnimationFrame(run);
    cancelFrame = () => cancelAnimationFrame(handle);
  } else {
    const timer = setTimeout(run, 16);
    cancelFrame = () => clearTimeout(timer);
  }
}

/** Applies the collected `blocked`/`seen` events now (the frame callback; tests call it directly). */
export function flushTabEvents(): void {
  cancelFrame?.();
  cancelFrame = null;
  if (pending.size === 0) return;
  const batch = new Map(pending);
  pending.clear();
  useBrowserTabs.setState((s) => ({
    tabs: s.tabs.map((x) => {
      const p = batch.get(x.id);
      if (!p) return x;
      const add = [...p.hosts]
        .filter((h) => !x.hosts.includes(h))
        .slice(0, Math.max(0, MAX_HOSTS - x.hosts.length));
      return {
        ...x,
        blocked: x.blocked + p.blocked,
        hosts: add.length > 0 ? [...x.hosts, ...add] : x.hosts,
      };
    }),
  }));
}

function onEvent(e: BrowserEvent): void {
  const tab = useBrowserTabs.getState().tabs.find((x) => x.id === e.tab);
  if (!tab) return;
  switch (e.event) {
    case 'url':
      if (e.url !== tab.url) pending.delete(e.tab);
      patch(e.tab, {
        url: e.url,
        blocked: e.url === tab.url ? tab.blocked : 0,
        hosts: e.url === tab.url ? tab.hosts : [],
      });
      enqueueHistory(e.tab, () => remember(tab, e.url));
      break;
    case 'title': {
      patch(e.tab, { title: e.title });
      // The address that is current now: a title never lands on the row of the page before.
      const url = tab.url;
      enqueueHistory(e.tab, () => rememberTitle(e.tab, url, e.title));
      break;
    }
    case 'loading':
      patch(e.tab, { loading: e.loading });
      break;
    case 'httpHeld':
      patch(e.tab, { held: e.url, loading: false });
      break;
    case 'popupBlocked':
      useUiStore.getState().toast(tBrowser.popupBlocked);
      break;
    case 'download':
      // Never saved by the webview: the address is offered to the Downloads module (a click starts it).
      useBrowserTabs.setState((s) => ({ offers: { ...s.offers, [e.tab]: e.url } }));
      break;
    case 'blocked':
      pendingFor(e.tab).blocked += 1;
      scheduleFlush();
      break;
    case 'seen': {
      // B1: the shell reports at most MAX_SEEN_HOSTS per tab; the list stays bounded here as well
      const p = pendingFor(e.tab);
      if (!tab.hosts.includes(e.host) && tab.hosts.length + p.hosts.size < MAX_HOSTS) {
        p.hosts.add(e.host);
        scheduleFlush();
      }
      break;
    }
    case 'unfiltered':
      useUiStore.getState().toast(tBrowser.unfiltered);
      break;
  }
}

export const useBrowserTabs = create<TabsState>((set, get) => ({
  tabs: [],
  activeId: null,
  bounds: { x: 0, y: 0, width: 800, height: 600 },
  pausedHosts: [],
  offers: {},
  newTab(isPrivate = false) {
    const id = ++counter;
    set((s) => ({ tabs: [...s.tabs, blank(id, isPrivate)], activeId: id }));
    return id;
  },
  setActive: (id) => set({ activeId: id }),
  setBounds(bounds) {
    const b = get().bounds;
    // Equal bounds (every resize callback reports them) notify nobody.
    if (
      b.x === bounds.x &&
      b.y === bounds.y &&
      b.width === bounds.width &&
      b.height === bounds.height
    )
      return;
    set({ bounds });
  },
  async go(id, url, allowHttp = false) {
    const tab = get().tabs.find((x) => x.id === id);
    if (!tab) return;
    patch(id, { held: null, error: null });
    const browser = getPlatform().browser;
    try {
      if (!tab.opened) {
        patch(id, { opened: true, url, loading: true });
        await withTimeout(
          browser.open(
            {
              tab: id,
              url,
              bounds: get().bounds,
              privateTab: tab.isPrivate,
              zoom: tab.zoom,
              allowHttp,
            },
            onEvent,
          ),
          OPEN_TIMEOUT_MS,
        );
      } else {
        await withTimeout(browser.navigate(id, url, allowHttp), OPEN_TIMEOUT_MS);
      }
    } catch (err) {
      const error = failureOf(err);
      if (tab.opened) {
        // A navigation failed: the tab and its page stay, the frame only says why.
        patch(id, { loading: false, url, error });
        return;
      }
      // Opening failed: no webview stays (Rust also closes one that arrives after a timeout), the
      // frame shows the reason, the address stays so "Im Systembrowser öffnen" and retry can use it.
      patch(id, { opened: false, loading: false, url, error });
      void browser.close(id).catch(() => undefined);
    }
  },
  async closeTab(id) {
    const { tabs, activeId } = get();
    const tab = tabs.find((x) => x.id === id);
    if (!tab) return;
    // Best effort: a native failure must not keep a dead tab in the strip.
    if (tab.opened)
      await getPlatform()
        .browser.close(id)
        .catch(() => undefined);
    lastHistory.delete(id);
    // A write still queued for the tab must not bring its row back into the map.
    void historyQueue.get(id)?.then(() => lastHistory.delete(id));
    historyQueue.delete(id);
    pending.delete(id);
    const rest = tabs.filter((x) => x.id !== id);
    const { [id]: _gone, ...offers } = get().offers;
    set({
      tabs: rest,
      offers,
      activeId: activeId === id ? (rest[rest.length - 1]?.id ?? null) : activeId,
      // A private tab leaves no trace, not even this one.
      ...(tab.opened && !tab.isPrivate && tab.url
        ? { lastClosed: { url: tab.url, title: tab.title } }
        : {}),
    });
  },
  async closeAll() {
    for (const tab of get().tabs) await get().closeTab(tab.id);
    set({ lastClosed: null });
  },
  lastClosed: null,
  forgetClosed() {
    set({ lastClosed: null });
  },
  async zoomBy(id, delta) {
    const tab = get().tabs.find((x) => x.id === id);
    if (!tab) return;
    const zoom =
      delta === 'reset'
        ? 1
        : Math.min(3, Math.max(0.25, Math.round((tab.zoom + delta) * 100) / 100));
    patch(id, { zoom });
    if (tab.opened) await getPlatform().browser.setZoom(id, zoom);
  },
  togglePause(host) {
    set((s) => ({
      pausedHosts: s.pausedHosts.includes(host)
        ? s.pausedHosts.filter((h) => h !== host)
        : [...s.pausedHosts, host],
    }));
  },
  dismissHeld: (id) => patch(id, { held: null }),
  markLost(ids) {
    if (ids.length === 0) return;
    // Only an opened tab can lose its webview; the address stays, so reopening needs one click.
    set((s) => ({
      tabs: s.tabs.map((x) =>
        ids.includes(x.id) && x.opened
          ? { ...x, opened: false, loading: false, held: null, error: 'gone' }
          : x,
      ),
    }));
  },
  dismissOffer: (tab) =>
    set((s) => {
      const { [tab]: _gone, ...offers } = s.offers;
      return { offers };
    }),
}));
