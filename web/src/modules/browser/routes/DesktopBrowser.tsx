import { useLiveQuery } from 'dexie-react-hooks';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useShallow } from 'zustand/react/shallow';
import { bus } from '@/core/events';
import { useModuleStates } from '@/core/modules/activation';
import { offerEnableModule } from '@/core/modules/offerEnable';
import { getPlatform } from '@/core/platform';
import type { BrowserConfig } from '@/core/platform/browser';
import { useSettings } from '@/core/settings/settings';
import { deleteWithUndo } from '@/core/undo/withToast';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { Button, Icon, IconButton, PageTitle, PHONE_QUERY, useMediaQuery } from '@/ui';
import { BlockerPanel } from '../components/BlockerPanel';
import { BookmarkList } from '../components/BookmarkList';
import { BrowserMenu } from '../components/BrowserMenu';
import { HistoryPanel } from '../components/HistoryPanel';
import { LoadingLine } from '../components/LoadingLine';
import { ReaderPanel } from '../components/ReaderPanel';
import { SIDE_PANEL_ID, SidePanel } from '../components/SidePanel';
import { StartPage } from '../components/StartPage';
import { TabOverview } from '../components/TabOverview';
import { TabStrip } from '../components/TabStrip';
import { Toolbar } from '../components/Toolbar';
import { tidyHistoryOnOpen } from '../lib/history';
import { clearBrowserData, previewable, purgePreviewsWhenOff, usePreviews } from '../lib/previews';
import { resolveInput } from '../lib/omnibox';
import { engineTemplate } from '../lib/searchEngines';
import { displayUrl, hostOf, isWebUrl, offerName } from '../lib/urlPolicy';
import { blockruleRepo, bookmarkRepo } from '../repo';
import { settings, type BrowserPrefs } from '../settings';
import { useBrowserTabs, type Tab } from '../tabsStore';
import styles from './BrowserPage.module.css';
import { tBrowser } from '@/strings.browser';

/** What the area shows: the page (or the start view), the tab overview or the reader. */
type View = 'page' | 'tabs' | 'reader';
/** What the side panel beside the area shows (closed: null). */
type Panel = 'menu' | 'bookmarks' | 'history' | 'blocker' | 'clear';

const NO_TABS: Tab[] = [];

/** The one cleanup path for the native tabs: hide all of them, never throw. */
function hideTabs(): void {
  void getPlatform()
    .browser.show(null)
    .then(useBrowserTabs.getState().markLost)
    .catch(() => undefined);
}

/**
 * The fields of the active tab the page itself shows. Selected with shallow equality: `blocked`,
 * `hosts`, `loading`, `title`, `zoom` and the bounds never re-render the page (the parts that show
 * them select them themselves).
 */
function useActiveTab() {
  return useBrowserTabs(
    useShallow((s) => {
      const x = s.tabs.find((t) => t.id === s.activeId);
      return {
        activeId: s.activeId,
        has: !!x,
        opened: !!x?.opened,
        url: x?.url ?? '',
        held: x?.held ?? null,
        error: x?.error ?? null,
        isPrivate: !!x?.isPrivate,
      };
    }),
  );
}

/** The built-in browser on the desktop (native webviews of the shell). */
export default function DesktopBrowser() {
  const platform = getPlatform().browser;
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const states = useModuleStates();
  const [stored] = useSettings('module.browser', settings.schema, settings.defaults);
  const prefs = (stored ?? settings.defaults) as BrowserPrefs;
  const active = useActiveTab();
  const { activeId } = active;
  const tab = active.has && activeId !== null ? { ...active, id: activeId } : null;
  const noTabs = useBrowserTabs((s) => s.tabs.length === 0);
  const pausedHosts = useBrowserTabs((s) => s.pausedHosts);
  const offerUrl = useBrowserTabs((s) => (activeId === null ? undefined : s.offers[activeId]));
  const offer =
    offerUrl !== undefined && activeId !== null ? { url: offerUrl, tab: activeId } : null;
  const [view, setView] = useState<View>('page');
  const [panel, setPanel] = useState<Panel | null>(null);
  // Narrow window: the panel takes the whole body row and the page is not shown while it is open.
  const phone = useMediaQuery(PHONE_QUERY);
  const moreButton = useRef<HTMLButtonElement>(null);
  // What the user is typing; shown instead of the tab's address until the next navigation.
  const [draft, setDraft] = useState<{ tab: number | null; text: string } | null>(null);
  const area = useRef<HTMLDivElement>(null);

  const marks = useLiveQuery(() => bookmarkRepo.active().toArray(), []);
  const rules = useLiveQuery(() => blockruleRepo.active().toArray(), []);

  // The tab overview shows every tab: only then does the page follow all tab changes.
  const overviewTabs = useBrowserTabs(useShallow((s) => (view === 'tabs' ? s.tabs : NO_TABS)));
  // Pictures for the cards: open, normal (never private) https tabs, only while the overview is shown.
  const previews = usePreviews(
    overviewTabs.filter((x) => x.opened && !x.isPrivate && previewable(x.url)).map((x) => x.url),
    prefs.tabPreview && view === 'tabs',
  );
  const template = engineTemplate(prefs.engine, prefs.customUrl);
  const current = tab && tab.opened ? tab.url : '';
  const marked = marks?.find((m) => m.url === current);
  // Reader mode needs an https page in a normal tab (the text is fetched without the tab's cookies).
  const canRead = !!tab && !tab.isPrivate && current.startsWith('https://');

  // After a failed open the address stays in the bar, so it can be corrected or retried.
  const input = draft && draft.tab === activeId ? draft.text : tab?.error ? tab.url : current;
  const setInput = (text: string) => setDraft({ tab: activeId, text });

  // Tombstones of a cleared history are tidied away deferred (idle, after first paint), once per session.
  useEffect(() => tidyHistoryOnOpen(), []);
  // Setting off: pictures left from before are purged (one cheap look, deferred, once per open).
  const previewsOff = stored !== undefined && !prefs.tabPreview;
  useEffect(() => (previewsOff ? purgePreviewsWhenOff() : undefined), [previewsOff]);

  // Tell the native side what to hold back and block: once settings and rules are loaded, and only
  // when the configuration really changed (a live query re-run hands out an equal list).
  const lastConfig = useRef<string | null>(null);
  useEffect(() => {
    if (stored === undefined || rules === undefined) return;
    const config: BrowserConfig = {
      warnHttp: prefs.httpWarning,
      blockerEnabled: prefs.blocker,
      rules: rules.map((r) => ({ kind: r.kind, value: r.value })),
      pausedHosts,
    };
    const key = JSON.stringify(config);
    if (key === lastConfig.current) return;
    lastConfig.current = key;
    void platform.configure(config);
  }, [platform, stored, prefs.httpWarning, prefs.blocker, rules, pausedHosts]);

  const open = useCallback(
    async (text: string, id: number | null = activeId, allowHttp = false) => {
      const res = resolveInput(text, template);
      if (!res) return;
      const target = id ?? useBrowserTabs.getState().newTab();
      setView('page');
      setPanel(null);
      setDraft(null);
      await useBrowserTabs.getState().go(target, res.url, allowHttp);
    },
    [activeId, template, setView, setPanel, setDraft],
  );
  const openUrl = (url: string) => void open(url);

  // `?url=` (from the widget tiles) opens an address once.
  useEffect(() => {
    const url = params.get('url');
    if (!url) return;
    setParams({}, { replace: true });
    if (isWebUrl(url)) queueMicrotask(() => void open(url, useBrowserTabs.getState().newTab()));
  }, [params, open, setParams]);

  // Place the native tab exactly over the area; hide it whenever a Nemo panel is shown. Every native
  // call here is best effort: a failing or hanging native side must never break the page (or the app).
  const showing = view === 'page' && !(phone && panel) && !!tab?.opened && !tab.held && !tab.error;
  useLayoutEffect(() => {
    const el = area.current;
    // The last `show` sent in this run: the direct call and the ResizeObserver's first callback report
    // the same place, which is sent once. Forgotten whenever the tabs were hidden.
    let lastShown: string | null = null;
    const hide = () => {
      lastShown = null;
      hideTabs();
    };
    const place = () => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      const bounds = { x: r.left, y: r.top, width: r.width, height: r.height };
      useBrowserTabs.getState().setBounds(bounds);
      if (showing && activeId !== null && document.visibilityState !== 'hidden') {
        const key = `${activeId}:${bounds.x},${bounds.y},${bounds.width},${bounds.height}`;
        if (key === lastShown) return;
        lastShown = key;
        void platform
          .show(activeId, bounds)
          .then(useBrowserTabs.getState().markLost)
          .catch(() => undefined);
      }
    };
    // The app went to the background (minimised, tray): hide the tab; coming back places it again.
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') hide();
      else place();
    };
    if (!showing) hide();
    place();
    const ro = new ResizeObserver(place);
    if (el) ro.observe(el);
    window.addEventListener('resize', place);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', place);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [platform, showing, activeId]);
  // Leaving the page (route change, error boundary) hides the tabs; they stay alive in the background.
  useEffect(() => () => hideTabs(), []);

  const toast = useUiStore.getState().toast;
  /** The active tab's title, read when it is needed (it does not re-render the page). */
  const titleNow = () => useBrowserTabs.getState().tabs.find((x) => x.id === activeId)?.title ?? '';

  async function toggleBookmark() {
    if (!tab || !isWebUrl(current)) return;
    if (marked) {
      await deleteWithUndo(() => bookmarkRepo.remove(marked.id), tBrowser.bookmarks.removed);
    } else {
      await bookmarkRepo.create({ title: titleNow() || displayUrl(current), url: current });
      toast(tBrowser.bookmarks.added);
    }
  }

  function saveToList() {
    if (!tab || !isWebUrl(current)) return;
    if (!states?.bookmarks) return void toast(tBrowser.listOff);
    void bus.emit('bookmark.requested', { title: titleNow() || displayUrl(current), url: current });
    toast(tBrowser.savedToList);
    setPanel(null);
  }

  function saveAsNote() {
    if (!tab || !isWebUrl(current)) return;
    const q = new URLSearchParams({
      new: '1',
      title: titleNow() || displayUrl(current),
      text: current,
    });
    void navigate(`/notes?${q.toString()}`);
  }

  /**
   * „Herunterladen“: the click is the user's yes; Downloads loads it into its folder and shows it in its Eingang. Only
   * a start takes the offer away; when it fails (or nobody answers) the bar stays and the toast leads to the dialog.
   */
  function download(): Promise<void> | undefined {
    if (!offer) return;
    const url = offer.url;
    const go = async () => {
      let outcome = 'failed' as 'started' | 'failed';
      await bus.emit('downloads.addRequested', {
        url,
        reply: (o) => {
          outcome = o;
        },
      });
      if (outcome === 'started') {
        if (useBrowserTabs.getState().offers[offer.tab] === url)
          useBrowserTabs.getState().dismissOffer(offer.tab);
        toast(
          tBrowser.download.started(offerName(url)),
          { label: tBrowser.download.show, run: () => void navigate('/downloads') },
          'download',
        );
      } else
        toast(tBrowser.download.failed, {
          label: tBrowser.download.toManager,
          run: () => void navigate(`/downloads?add=${encodeURIComponent(url)}`),
        });
    };
    if (states?.downloads) return go();
    offerEnableModule('downloads', tBrowser.download.needModule, go);
  }

  /** „Ordner wählen …“: the add dialog of Downloads, prefilled; nothing starts before its own click. */
  function sendToManager() {
    if (!offer) return;
    const go = () => {
      useBrowserTabs.getState().dismissOffer(offer.tab);
      void navigate(`/downloads?add=${encodeURIComponent(offer.url)}`);
    };
    if (states?.downloads) go();
    else offerEnableModule('downloads', tBrowser.download.needModule, go);
  }

  const pickTab = (id: number) => {
    useBrowserTabs.getState().setActive(id);
    setView('page');
  };
  const newTab = (isPrivate = false) => {
    useBrowserTabs.getState().newTab(isPrivate);
    setView('page');
  };

  /** Closes the side panel; the focus goes back to "⋯" when it was inside the panel. */
  const refocusMore = useRef(false);
  const closePanel = () => {
    setPanel(null);
    // After the render: without tabs on a narrow window "⋯" moves from the tab row back into the hero.
    refocusMore.current = panel !== null;
  };
  useLayoutEffect(() => {
    if (panel || !refocusMore.current) return;
    refocusMore.current = false;
    moreButton.current?.focus();
  }, [panel]);
  // Esc while the focus is in the browser's chrome or panel closes the panel.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape' && panel && !e.defaultPrevented) {
      e.preventDefault();
      closePanel();
    }
  };

  // The start view: no tab, or a tab without a page (and without an error or a held page). There the
  // hero field of the start page is the address field; elsewhere row 2 holds it (one field at a time).
  const onStart = !tab || (!tab.opened && !tab.error && !tab.held);
  const showToolbar = !onStart || view !== 'page';

  // No tab, and the start view is in sight: no tab row ("+" is not needed, the field opens a tab); "⋯" sits at
  // the end of the hero row instead. Otherwise (tabs, the overview, a narrow window with the panel over the
  // area) the tab row carries it as before. One button either way, so the focus finds it again on Esc.
  const moreInHero = noTabs && view === 'page' && !(phone && panel);
  const moreMenu = (
    <IconButton
      ref={moreButton}
      label={tBrowser.toolbar.menu}
      aria-expanded={!!panel}
      aria-controls={panel ? SIDE_PANEL_ID : undefined}
      onClick={() => setPanel(panel ? null : 'menu')}
    >
      <Icon name="more" />
    </IconButton>
  );

  const panelTitle: Record<Panel, string> = {
    menu: tBrowser.toolbar.menu,
    bookmarks: tBrowser.bookmarks.title,
    history: tBrowser.history.title,
    blocker: tBrowser.blocker.title,
    clear: tBrowser.clear.title,
  };

  return (
    <div className={styles.root} onKeyDown={onKeyDown}>
      <PageTitle title={t.browser.meta.name} />
      <div className={styles.chrome}>
        {moreInHero ? null : (
          <div className={styles.tabRow}>
            <TabStrip onPick={pickTab} onNew={() => newTab()} />
            <span className={styles.tabRowEnd}>{moreMenu}</span>
          </div>
        )}

        {showToolbar ? (
          <Toolbar
            tabId={tab?.id ?? null}
            opened={!!tab?.opened}
            isPrivate={!!tab?.isPrivate}
            input={input}
            current={current}
            marked={!!marked}
            onInput={setInput}
            onSubmit={() => void open(input)}
            onToggleBookmark={() => void toggleBookmark()}
          />
        ) : null}
        <LoadingLine tabId={activeId} />
      </div>

      {offer ? (
        <OfferBar
          key={`${offer.tab}-${offer.url}`}
          url={offer.url}
          onDownload={download}
          onChooseFolder={sendToManager}
          onDismiss={() => useBrowserTabs.getState().dismissOffer(offer.tab)}
        />
      ) : null}

      <div className={styles.body}>
        <div
          ref={area}
          className={[
            styles.area,
            showing ? styles.native : '',
            phone && panel ? styles.areaHidden : '',
          ].join(' ')}
        >
          {view === 'tabs' ? (
            <TabOverview
              tabs={overviewTabs}
              activeId={activeId}
              previews={previews}
              onPick={pickTab}
              onClose={(id) => void useBrowserTabs.getState().closeTab(id)}
              onNew={() => newTab()}
            />
          ) : view === 'reader' ? (
            canRead ? (
              <ReaderPanel url={current} onBack={() => setView('page')} />
            ) : (
              <div className={styles.panel}>
                <p className={styles.muted}>{tBrowser.reader.unavailable}</p>
                <div className={styles.actions}>
                  <Button onClick={() => setView('page')}>{tBrowser.reader.back}</Button>
                </div>
              </div>
            )
          ) : tab?.error ? (
            <div className={styles.panel} role="alert" data-testid="browser-failed">
              <h2>
                {tab.error === 'gone'
                  ? tBrowser.failed.gone
                  : tBrowser.failed.title(tBrowser.failed[tab.error])}
              </h2>
              <p className={styles.muted}>{tBrowser.failed.body}</p>
              <div className={styles.actions}>
                {isWebUrl(tab.url) ? (
                  <Button onClick={() => void getPlatform().app.openUrl(tab.url)}>
                    {tBrowser.failed.openSystem}
                  </Button>
                ) : null}
                <Button variant="primary" onClick={() => void open(tab.url, tab.id)}>
                  {tab.error === 'gone' ? tBrowser.failed.reopen : tBrowser.failed.retry}
                </Button>
              </div>
            </div>
          ) : tab?.held ? (
            <div className={styles.panel}>
              <h2>{tBrowser.http.title}</h2>
              <p>{tBrowser.http.body(hostOf(tab.held))}</p>
              <div className={styles.actions}>
                <Button onClick={() => useBrowserTabs.getState().dismissHeld(tab.id)}>
                  {tBrowser.http.back}
                </Button>
                <Button variant="primary" onClick={() => void open(tab.held!, tab.id, true)}>
                  {tBrowser.http.proceed}
                </Button>
              </div>
            </div>
          ) : onStart ? (
            <StartPage
              input={input}
              onInput={setInput}
              onSubmit={() => void open(input)}
              inPrivateTab={!!tab?.isPrivate}
              historyOn={prefs.history}
              marks={marks}
              onOpen={openUrl}
              onShowAllBookmarks={() => setPanel('bookmarks')}
              reopen
              heroEnd={moreInHero ? moreMenu : undefined}
              previews={prefs.tabPreview && !tab?.isPrivate}
              foot={
                <>
                  <Button variant="ghost" onClick={() => newTab(true)}>
                    <Icon name="lock" size={18} />
                    {tBrowser.start.newPrivate}
                  </Button>
                  {/* The setting is the off switch for this line (Einstellungen → Browser). */}
                  {prefs.hint ? <p className={styles.footHint}>{tBrowser.hint}</p> : null}
                </>
              }
            />
          ) : null}
        </div>

        {panel ? (
          <SidePanel
            title={panelTitle[panel]}
            viewKey={panel}
            onBack={panel === 'menu' ? undefined : () => setPanel('menu')}
            onClose={closePanel}
          >
            {panel === 'menu' ? (
              <BrowserMenu
                tabId={tab?.id ?? null}
                isPrivate={!!tab?.isPrivate}
                current={current}
                pageOpen={!!tab?.opened && !tab.error}
                canRead={canRead}
                inOverview={view === 'tabs'}
                onReader={() => {
                  setView('reader');
                  setPanel(null);
                }}
                onSaveToList={saveToList}
                onSaveAsNote={saveAsNote}
                onNewPrivate={() => {
                  newTab(true);
                  setPanel(null);
                }}
                onAllTabs={() => {
                  setView(view === 'tabs' ? 'page' : 'tabs');
                  setPanel(null);
                }}
                onBookmarks={() => setPanel('bookmarks')}
                onHistory={() => setPanel('history')}
                onBlocker={() => setPanel('blocker')}
                onClear={() => setPanel('clear')}
              />
            ) : panel === 'bookmarks' ? (
              <BookmarkList marks={marks} empty={tBrowser.bookmarks.empty} onOpen={openUrl} />
            ) : panel === 'history' ? (
              <HistoryPanel historyOn={prefs.history} onOpen={openUrl} />
            ) : panel === 'blocker' ? (
              <BlockerPanel
                tabId={tab?.id ?? null}
                opened={!!tab?.opened}
                current={current}
                blockerOn={prefs.blocker}
                rules={rules}
              />
            ) : (
              <div className={styles.panel}>
                <p>{tBrowser.clear.body}</p>
                <div className={styles.actions}>
                  <Button onClick={() => setPanel('menu')}>{t.actions.cancel}</Button>
                  <Button
                    variant="danger"
                    onClick={() => {
                      void (async () => {
                        await useBrowserTabs.getState().closeAll();
                        try {
                          await clearBrowserData(() => platform.clearData());
                          toast(tBrowser.clear.done);
                        } catch {
                          toast(tBrowser.clear.failed);
                        }
                        closePanel();
                      })();
                    }}
                  >
                    {tBrowser.clear.confirm}
                  </Button>
                </div>
              </div>
            )}
          </SidePanel>
        ) : null}
      </div>
    </div>
  );
}

/** How long „Herunterladen“ waits after an offer appears or changes: a page cannot swap the file under a click. */
const OFFER_ARM_MS = 500;

/**
 * A page's download, waiting for the user (L1): name and host in words, „Herunterladen“ as the one filled action. Keyed
 * by tab and address, so a new offer starts disarmed again; while a hand-over runs „Herunterladen“ takes no second
 * click (no second job for the same file).
 */
function OfferBar({
  url,
  onDownload,
  onChooseFolder,
  onDismiss,
}: {
  url: string;
  onDownload: () => Promise<void> | undefined;
  onChooseFolder: () => void;
  onDismiss: () => void;
}) {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const start = () => {
    const running = onDownload();
    if (!running) return;
    setBusy(true);
    void running.finally(() => setBusy(false));
  };
  useEffect(() => {
    const timer = setTimeout(() => setArmed(true), OFFER_ARM_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className={styles.offer} role="status">
      <span>{tBrowser.download.offer(offerName(url), hostOf(url))}</span>
      <span className={styles.actions}>
        <Button variant="primary" onClick={start} disabled={!armed || busy}>
          <Icon name="download" size={18} />
          {tBrowser.download.start}
        </Button>
        <Button onClick={onChooseFolder}>{tBrowser.download.toManager}</Button>
        <Button onClick={() => void getPlatform().app.openUrl(url)} disabled={!armed}>
          {tBrowser.download.openSystem}
        </Button>
        <IconButton label={tBrowser.download.dismiss} onClick={onDismiss}>
          <Icon name="close" size={18} />
        </IconButton>
      </span>
    </div>
  );
}
