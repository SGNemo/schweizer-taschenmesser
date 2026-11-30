import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { bus } from '@/core/events';
import { sendLabel, sendLine, sendToDevice, useDeviceTargets } from '@/core/exchange/send';
import { useModuleStates } from '@/core/modules/activation';
import { offerEnableModule } from '@/core/modules/offerEnable';
import { getPlatform } from '@/core/platform';
import { useSettings } from '@/core/settings/settings';
import { deleteWithUndo } from '@/core/undo/withToast';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import {
  Button,
  EmptyState,
  Icon,
  IconButton,
  ItemList,
  ItemRow,
  PageTitle,
  TextField,
} from '@/ui';
import { ReaderPanel } from '../components/ReaderPanel';
import { TabOverview } from '../components/TabOverview';
import { engineTemplate } from '../lib/searchEngines';
import { resolveInput } from '../lib/omnibox';
import { SignatureMark } from '@/ui/identity';
import { displayUrl, hostOf, isWebUrl, offerName } from '../lib/urlPolicy';
import { reopenTarget } from '../lib/reopen';
import { blockruleRepo, bookmarkRepo, historyRepo } from '../repo';
import { settings, type BrowserPrefs } from '../settings';
import { useTabPreviews } from '../tabPreviews';
import { useBrowserTabs } from '../tabsStore';
import ExternalBrowser from './ExternalBrowser';
import styles from './BrowserPage.module.css';

type View = 'page' | 'menu' | 'bookmarks' | 'history' | 'blocker' | 'clear' | 'tabs' | 'reader';

/** The one cleanup path for the native tabs: hide all of them, never throw. */
function hideTabs(): void {
  const browser = getPlatform().browser;
  if (browser.supported)
    void browser
      .show(null)
      .then(useBrowserTabs.getState().markLost)
      .catch(() => undefined);
}

export default function BrowserPage() {
  const platform = getPlatform().browser;
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const states = useModuleStates();
  const [stored] = useSettings('module.browser', settings.schema, settings.defaults);
  const prefs = (stored ?? settings.defaults) as BrowserPrefs;
  const { tabs, activeId, pausedHosts, offer } = useBrowserTabs();
  const tab = tabs.find((x) => x.id === activeId) ?? null;
  const [view, setView] = useState<View>('page');
  // What the user is typing; shown instead of the tab's address until the next navigation.
  const [draft, setDraft] = useState<{ tab: number | null; text: string } | null>(null);
  const [hintOpen, setHintOpen] = useState(true);
  const area = useRef<HTMLDivElement>(null);

  const marks = useLiveQuery(() => bookmarkRepo.active().toArray(), []);
  const visits = useLiveQuery(
    async () => (await historyRepo.active().toArray()).reverse().slice(0, 100),
    [],
  );
  const rules = useLiveQuery(() => blockruleRepo.active().toArray(), []);
  // The last pages visited, each address once (history is empty when it is switched off).
  const recent = useMemo(() => {
    const seen = new Set<string>();
    return (visits ?? []).filter((v) => !seen.has(v.url) && !!seen.add(v.url)).slice(0, 6);
  }, [visits]);

  // "Tab neu öffnen" on the start view: the tab closed last in this session, else – only while no page is open in any
  // tab, which is the state after a restart – the last page of the history (and only while the history is on). Not in
  // a private tab: it would load a normal page there.
  const lastClosed = useBrowserTabs((s) => s.lastClosed);
  const lastVisit = recent[0];
  const reopen = reopenTarget({
    lastClosed,
    inPrivateTab: !!tab?.isPrivate,
    anyOpen: tabs.some((x) => x.opened),
    openUrls: tabs.filter((x) => x.opened && !x.isPrivate).map((x) => x.url),
    historyOn: prefs.history,
    lastVisit,
  });
  // The offer names its page: the list below does not repeat it.
  const recentRows = reopen ? recent.filter((v) => v.url !== reopen.url) : recent;

  const previews = useTabPreviews(tabs, prefs.tabPreview && view === 'tabs');
  const template = engineTemplate(prefs.engine, prefs.customUrl);
  const current = tab && tab.opened ? tab.url : '';
  // „An dein Handy senden“ (device exchange, package 3): the page's address, never from a private tab
  const deviceSide = useDeviceTargets((s) => s.side);
  const deviceTargets = useDeviceTargets((s) => s.targets);
  const marked = marks?.find((m) => m.url === current);
  // Reader mode needs an https page in a normal tab (the text is fetched without the tab's cookies).
  const canRead = !!tab && !tab.isPrivate && current.startsWith('https://');

  // After a failed open the address stays in the bar, so it can be corrected or retried.
  const input = draft && draft.tab === activeId ? draft.text : tab?.error ? tab.url : current;
  const setInput = (text: string) => setDraft({ tab: activeId, text });

  // Tell the native side what to hold back and block.
  useEffect(() => {
    if (!platform.supported) return;
    void platform.configure({
      warnHttp: prefs.httpWarning,
      blockerEnabled: prefs.blocker,
      rules: (rules ?? []).map((r) => ({ kind: r.kind, value: r.value })),
      pausedHosts,
    });
  }, [platform, prefs.httpWarning, prefs.blocker, rules, pausedHosts]);

  const open = useCallback(
    async (text: string, id: number | null = activeId, allowHttp = false) => {
      const res = resolveInput(text, template);
      if (!res) return;
      const target = id ?? useBrowserTabs.getState().newTab();
      setView('page');
      setDraft(null);
      await useBrowserTabs.getState().go(target, res.url, allowHttp);
    },
    [activeId, template],
  );

  // `?url=` (from the widget tiles) opens an address once.
  useEffect(() => {
    const url = params.get('url');
    if (!url || !platform.supported) return;
    setParams({}, { replace: true });
    if (isWebUrl(url)) queueMicrotask(() => void open(url, useBrowserTabs.getState().newTab()));
  }, [params, platform, open, setParams]);

  // Place the native tab exactly over the area; hide it whenever a Nemo panel is shown. Every native
  // call here is best effort: a failing or hanging native side must never break the page (or the app).
  const showing = view === 'page' && !!tab?.opened && !tab.held && !tab.error;
  useLayoutEffect(() => {
    if (!platform.supported) return;
    const el = area.current;
    const place = () => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      const bounds = { x: r.left, y: r.top, width: r.width, height: r.height };
      useBrowserTabs.getState().setBounds(bounds);
      if (showing && activeId !== null && document.visibilityState !== 'hidden')
        void platform
          .show(activeId, bounds)
          .then(useBrowserTabs.getState().markLost)
          .catch(() => undefined);
    };
    // The app went to the background (minimised, tray): hide the tab; coming back places it again.
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') hideTabs();
      else place();
    };
    if (!showing) hideTabs();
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
  const hosts = (tab?.hosts ?? []).filter((h) => h !== hostOf(current));

  async function toggleBookmark() {
    if (!tab || !isWebUrl(current)) return;
    if (marked) {
      await deleteWithUndo(() => bookmarkRepo.remove(marked.id), t.browser.bookmarks.removed);
    } else {
      await bookmarkRepo.create({ title: tab.title || displayUrl(current), url: current });
      toast(t.browser.bookmarks.added);
    }
  }

  function saveToList() {
    if (!tab || !isWebUrl(current)) return;
    if (!states?.bookmarks) return void toast(t.browser.listOff);
    void bus.emit('bookmark.requested', { title: tab.title || displayUrl(current), url: current });
    toast(t.browser.savedToList);
    setView('page');
  }

  function saveAsNote() {
    if (!tab || !isWebUrl(current)) return;
    const q = new URLSearchParams({
      new: '1',
      title: tab.title || displayUrl(current),
      text: current,
    });
    void navigate(`/notes?${q.toString()}`);
  }

  function sendToManager() {
    if (!offer) return;
    const go = () => {
      useBrowserTabs.getState().dismissOffer();
      void navigate(`/downloads?add=${encodeURIComponent(offer.url)}`);
    };
    if (states?.downloads) go();
    else offerEnableModule('downloads', t.browser.download.needModule, go);
  }

  async function blockHost(host: string) {
    await blockruleRepo.create({ kind: 'domain', value: host });
    toast(t.browser.blocker.ruleAdded);
  }

  if (!platform.supported && getPlatform().customTabs.supported) return <ExternalBrowser />;

  if (!platform.supported) {
    return (
      <>
        <PageTitle title={t.browser.meta.name} />
        <EmptyState
          title={t.browser.unsupported.title}
          testId="browser-empty"
          motif={<SignatureMark id="addressBar" size={64} />}
        >
          {t.browser.unsupported.body}
        </EmptyState>
      </>
    );
  }

  const mark = tab?.isPrivate ? (
    <span className={styles.private}>{t.browser.toolbar.privateTab}</span>
  ) : null;

  return (
    <div className={styles.root}>
      <PageTitle title={t.browser.meta.name} />
      <nav className={styles.tabs} aria-label={t.browser.toolbar.tabs} data-testid="tab-strip">
        {tabs.map((x) => (
          <div key={x.id} className={`${styles.tab} ${x.id === activeId ? styles.tabActive : ''}`}>
            <button
              type="button"
              aria-current={x.id === activeId ? 'page' : undefined}
              className={styles.tabTitle}
              onClick={() => {
                useBrowserTabs.getState().setActive(x.id);
                setView('page');
              }}
            >
              {x.isPrivate ? '◐ ' : ''}
              {x.title || (x.opened ? displayUrl(x.url) : t.browser.toolbar.untitled)}
            </button>
            <IconButton
              label={t.browser.toolbar.closeTab}
              onClick={() => void useBrowserTabs.getState().closeTab(x.id)}
            >
              <Icon name="close" />
            </IconButton>
          </div>
        ))}
        <IconButton
          label={t.browser.toolbar.newTab}
          onClick={() => {
            useBrowserTabs.getState().newTab();
            setView('page');
          }}
        >
          <Icon name="plus" />
        </IconButton>
        {tabs.length > 0 ? (
          <IconButton
            label={view === 'tabs' ? t.browser.tabs.back : t.browser.tabs.openAll}
            onClick={() => setView(view === 'tabs' ? 'page' : 'tabs')}
          >
            <Icon name="grid" />
          </IconButton>
        ) : null}
      </nav>

      <form
        className={styles.bar}
        onSubmit={(e) => {
          e.preventDefault();
          void open(input);
        }}
      >
        <IconButton
          label={t.browser.toolbar.back}
          disabled={!tab?.opened}
          onClick={() => tab && void platform.back(tab.id)}
        >
          <Icon name="chevronLeft" />
        </IconButton>
        <IconButton
          label={t.browser.toolbar.forward}
          disabled={!tab?.opened}
          onClick={() => tab && void platform.forward(tab.id)}
        >
          <Icon name="chevronRight" />
        </IconButton>
        <IconButton
          label={t.browser.toolbar.reload}
          disabled={!tab?.opened}
          onClick={() => tab && void platform.reload(tab.id)}
        >
          <Icon name="sync" />
        </IconButton>
        <div className={styles.address}>
          <TextField
            label={t.browser.toolbar.address}
            labelHidden
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onFocus={(e) => e.target.select()}
            placeholder={t.browser.toolbar.address}
            data-autofocus
          />
        </div>
        {mark}
        <IconButton
          label={marked ? t.browser.toolbar.removeBookmark : t.browser.toolbar.addBookmark}
          disabled={!isWebUrl(current)}
          onClick={() => void toggleBookmark()}
        >
          <Icon name="star" />
        </IconButton>
        <IconButton
          label={t.browser.toolbar.menu}
          onClick={() => setView(view === 'menu' ? 'page' : 'menu')}
        >
          <Icon name="more" />
        </IconButton>
      </form>

      {prefs.hint && hintOpen ? (
        <div className={styles.hint}>
          <span>{t.browser.hint}</span>
          <IconButton label={t.browser.hintClose} onClick={() => setHintOpen(false)}>
            <Icon name="close" />
          </IconButton>
        </div>
      ) : null}

      {offer ? (
        <div className={styles.offer} role="status">
          <span>{t.browser.download.offer(offerName(offer.url))}</span>
          <span className={styles.actions}>
            <Button onClick={sendToManager}>{t.browser.download.toManager}</Button>
            <Button onClick={() => void getPlatform().app.openUrl(offer.url)}>
              {t.browser.download.openSystem}
            </Button>
            <Button onClick={() => useBrowserTabs.getState().dismissOffer()}>
              {t.browser.download.dismiss}
            </Button>
          </span>
        </div>
      ) : null}

      <div ref={area} className={`${styles.area} ${showing ? styles.native : ''}`}>
        {view === 'menu' ? (
          <ItemList label={t.browser.toolbar.menu}>
            <ItemRow
              title={t.browser.menu.saveToList}
              lead={<Icon name="bookmark" />}
              onOpen={saveToList}
            />
            {canRead ? (
              <ItemRow
                title={t.browser.menu.reader}
                lead={<Icon name="eye" />}
                onOpen={() => setView('reader')}
              />
            ) : null}
            <ItemRow
              title={t.browser.menu.saveAsNote}
              lead={<Icon name="note" />}
              onOpen={saveAsNote}
            />
            {tab && !tab.isPrivate && isWebUrl(current)
              ? deviceTargets.map((d) => (
                  <ItemRow
                    key={`send-${d.id}`}
                    title={sendLabel(deviceSide, d)}
                    lead={<Icon name="swap" />}
                    onOpen={() =>
                      void sendToDevice({ kind: 'link', body: current, peer: d.id }).then((o) =>
                        toast(sendLine(deviceSide, o)),
                      )
                    }
                  />
                ))
              : null}
            <ItemRow
              title={t.browser.menu.openSystem}
              lead={<Icon name="external" />}
              onOpen={() => {
                if (isWebUrl(current)) void getPlatform().app.openUrl(current);
              }}
            />
            <ItemRow
              title={t.browser.menu.zoom(Math.round((tab?.zoom ?? 1) * 100))}
              meta={t.browser.menu.findHint}
              lead={<Icon name="search" />}
              end={
                <span className={styles.actions}>
                  <IconButton
                    label={t.browser.menu.zoomOut}
                    onClick={() => tab && void useBrowserTabs.getState().zoomBy(tab.id, -0.1)}
                  >
                    <Icon name="minus" />
                  </IconButton>
                  <IconButton
                    label={t.browser.menu.zoomIn}
                    onClick={() => tab && void useBrowserTabs.getState().zoomBy(tab.id, 0.1)}
                  >
                    <Icon name="plus" />
                  </IconButton>
                  <IconButton
                    label={t.browser.menu.zoomReset}
                    onClick={() => tab && void useBrowserTabs.getState().zoomBy(tab.id, 'reset')}
                  >
                    <Icon name="reset" />
                  </IconButton>
                </span>
              }
            />
            <ItemRow
              title={t.browser.menu.newPrivate}
              lead={<Icon name="lock" />}
              onOpen={() => {
                useBrowserTabs.getState().newTab(true);
                setView('page');
              }}
            />
            <ItemRow
              title={t.browser.menu.bookmarks}
              lead={<Icon name="star" />}
              onOpen={() => setView('bookmarks')}
            />
            <ItemRow
              title={t.browser.menu.history}
              lead={<Icon name="clock" />}
              onOpen={() => setView('history')}
            />
            <ItemRow
              title={t.browser.menu.blocker}
              meta={tab?.blocked ? t.browser.blocker.blockedCount(tab.blocked) : undefined}
              lead={<Icon name="eye" />}
              onOpen={() => setView('blocker')}
            />
            <ItemRow
              title={t.browser.menu.clearData}
              lead={<Icon name="trash" />}
              onOpen={() => setView('clear')}
            />
          </ItemList>
        ) : view === 'tabs' ? (
          <TabOverview
            tabs={tabs}
            activeId={activeId}
            previews={previews}
            onPick={(id) => {
              useBrowserTabs.getState().setActive(id);
              setView('page');
            }}
            onClose={(id) => void useBrowserTabs.getState().closeTab(id)}
            onNew={() => {
              useBrowserTabs.getState().newTab();
              setView('page');
            }}
          />
        ) : view === 'reader' ? (
          canRead ? (
            <ReaderPanel url={current} onBack={() => setView('page')} />
          ) : (
            <div className={styles.panel}>
              <p className={styles.muted}>{t.browser.reader.unavailable}</p>
              <div className={styles.actions}>
                <Button onClick={() => setView('page')}>{t.browser.reader.back}</Button>
              </div>
            </div>
          )
        ) : view === 'bookmarks' ? (
          <div className={styles.panel}>
            <h2>{t.browser.bookmarks.title}</h2>
            {marks && marks.length === 0 ? (
              <p className={styles.muted}>{t.browser.bookmarks.empty}</p>
            ) : null}
            <ItemList label={t.browser.bookmarks.title}>
              {(marks ?? []).map((m) => (
                <ItemRow
                  key={m.id}
                  title={m.title}
                  meta={displayUrl(m.url)}
                  onOpen={() => void open(m.url)}
                  actions={
                    <IconButton
                      label={t.actions.delete}
                      onClick={() =>
                        void deleteWithUndo(
                          () => bookmarkRepo.remove(m.id),
                          t.browser.bookmarks.removed,
                        )
                      }
                    >
                      <Icon name="trash" />
                    </IconButton>
                  }
                />
              ))}
            </ItemList>
          </div>
        ) : view === 'history' ? (
          <div className={styles.panel}>
            <h2>{t.browser.history.title}</h2>
            {!prefs.history ? <p className={styles.muted}>{t.browser.history.off}</p> : null}
            {visits && visits.length === 0 ? (
              <p className={styles.muted}>{t.browser.history.empty}</p>
            ) : null}
            <ItemList label={t.browser.history.title}>
              {(visits ?? []).map((v) => (
                <ItemRow
                  key={v.id}
                  title={v.title || displayUrl(v.url)}
                  meta={displayUrl(v.url)}
                  onOpen={() => void open(v.url)}
                />
              ))}
            </ItemList>
            {visits && visits.length > 0 ? (
              <div className={styles.actions}>
                <Button
                  onClick={() => {
                    // A cleared history names no page any more, not as "Zuletzt offen" either.
                    useBrowserTabs.getState().forgetClosed();
                    void deleteWithUndo(async () => {
                      for (const v of await historyRepo.active().toArray())
                        await historyRepo.remove(v.id);
                    }, t.browser.history.cleared);
                  }}
                >
                  {t.browser.history.clear}
                </Button>
              </div>
            ) : null}
          </div>
        ) : view === 'blocker' ? (
          <div className={styles.panel}>
            <h2>{t.browser.blocker.title}</h2>
            <p className={styles.muted}>{t.browser.blocker.intro}</p>
            {!prefs.blocker ? <p>{t.browser.blocker.off}</p> : null}
            {tab?.opened ? (
              <>
                <p>{t.browser.blocker.blockedCount(tab.blocked)}</p>
                {hostOf(current) ? (
                  <div className={styles.actions}>
                    <Button onClick={() => useBrowserTabs.getState().togglePause(hostOf(current))}>
                      {pausedHosts.includes(hostOf(current))
                        ? t.browser.blocker.resumeSite
                        : t.browser.blocker.pauseSite}
                    </Button>
                  </div>
                ) : null}
                <h3>{t.browser.blocker.thirdParties}</h3>
                {hosts.length === 0 ? (
                  <p className={styles.muted}>{t.browser.blocker.none}</p>
                ) : null}
                <ItemList label={t.browser.blocker.thirdParties}>
                  {hosts.map((h) => (
                    <ItemRow
                      key={h}
                      title={h}
                      end={
                        <Button onClick={() => void blockHost(h)}>{t.browser.blocker.block}</Button>
                      }
                    />
                  ))}
                </ItemList>
              </>
            ) : null}
            <h3>{t.browser.blocker.rules}</h3>
            {rules && rules.length === 0 ? (
              <p className={styles.muted}>{t.browser.blocker.noRules}</p>
            ) : null}
            <ItemList label={t.browser.blocker.rules}>
              {(rules ?? []).map((r) => (
                <ItemRow
                  key={r.id}
                  title={r.value}
                  actions={
                    <IconButton
                      label={t.browser.blocker.removeRule}
                      onClick={() => void deleteWithUndo(() => blockruleRepo.remove(r.id))}
                    >
                      <Icon name="trash" />
                    </IconButton>
                  }
                />
              ))}
            </ItemList>
          </div>
        ) : view === 'clear' ? (
          <div className={styles.panel}>
            <h2>{t.browser.clear.title}</h2>
            <p>{t.browser.clear.body}</p>
            <div className={styles.actions}>
              <Button onClick={() => setView('page')}>{t.actions.cancel}</Button>
              <Button
                variant="danger"
                onClick={() => {
                  void (async () => {
                    await useBrowserTabs.getState().closeAll();
                    await platform.clearData();
                    toast(t.browser.clear.done);
                    setView('page');
                  })();
                }}
              >
                {t.browser.clear.confirm}
              </Button>
            </div>
          </div>
        ) : tab?.error ? (
          <div className={styles.panel} role="alert" data-testid="browser-failed">
            <h2>
              {tab.error === 'gone'
                ? t.browser.failed.gone
                : t.browser.failed.title(t.browser.failed[tab.error])}
            </h2>
            <p className={styles.muted}>{t.browser.failed.body}</p>
            <div className={styles.actions}>
              {isWebUrl(tab.url) ? (
                <Button onClick={() => void getPlatform().app.openUrl(tab.url)}>
                  {t.browser.failed.openSystem}
                </Button>
              ) : null}
              <Button variant="primary" onClick={() => void open(tab.url, tab.id)}>
                {tab.error === 'gone' ? t.browser.failed.reopen : t.browser.failed.retry}
              </Button>
            </div>
          </div>
        ) : tab?.held ? (
          <div className={styles.panel}>
            <h2>{t.browser.http.title}</h2>
            <p>{t.browser.http.body(hostOf(tab.held))}</p>
            <div className={styles.actions}>
              <Button onClick={() => useBrowserTabs.getState().dismissHeld(tab.id)}>
                {t.browser.http.back}
              </Button>
              <Button variant="primary" onClick={() => void open(tab.held!, tab.id, true)}>
                {t.browser.http.proceed}
              </Button>
            </div>
          </div>
        ) : !tab?.opened ? (
          <div className={styles.panel}>
            <h2>{t.browser.start.title}</h2>
            <p className={styles.muted}>{t.browser.start.body}</p>
            {/* Tabs live in memory only: after a restart, or after closing the last tab, the page that was open is one
                click away (never a private tab; with the history off only the tab closed in this session). */}
            {reopen ? (
              <div className={styles.reopen} data-testid="browser-reopen">
                <Button
                  onClick={() => {
                    useBrowserTabs.getState().forgetClosed();
                    void open(reopen.url);
                  }}
                >
                  {t.browser.start.reopen}
                </Button>
                <span className={styles.muted}>
                  {t.browser.start.reopenHint(reopen.title || displayUrl(reopen.url))}
                </span>
              </div>
            ) : null}
            <h3>{t.browser.start.bookmarks}</h3>
            {marks && marks.length === 0 ? (
              <p className={styles.muted}>{t.browser.start.none}</p>
            ) : null}
            <ul className={styles.tiles} aria-label={t.browser.start.bookmarks}>
              {(marks ?? []).slice(0, 12).map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    className={styles.tile}
                    title={m.title}
                    onClick={() => void open(m.url)}
                  >
                    <span className={styles.tileMark} aria-hidden="true">
                      {(hostOf(m.url) ?? m.title)
                        .replace(/^[^\p{L}\p{N}]+/u, '')
                        .charAt(0)
                        .toUpperCase() || '·'}
                    </span>
                    <span className={styles.tileLabel}>{m.title}</span>
                  </button>
                </li>
              ))}
            </ul>
            {recentRows.length > 0 ? (
              <>
                <h3>{t.browser.start.recent}</h3>
                <ItemList label={t.browser.start.recent}>
                  {recentRows.map((v) => (
                    <ItemRow
                      key={v.id}
                      title={v.title || displayUrl(v.url)}
                      meta={displayUrl(v.url)}
                      onOpen={() => void open(v.url)}
                    />
                  ))}
                </ItemList>
              </>
            ) : null}
            <div className={styles.actions}>
              <Button
                onClick={() => {
                  useBrowserTabs.getState().newTab(true);
                }}
              >
                {t.browser.start.newPrivate}
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
