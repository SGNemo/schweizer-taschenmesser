import { SafeModeBanner } from './SafeModeBanner';
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { useLaunchOpen } from '@/quickCapture/launchOpen';
import { useNativeShare } from '@/quickCapture/nativeShare';
import { t } from '@/strings';
import { useUiStore } from '@/stores/ui';
import { isFocusPath } from '@/core/focus/path';
import { OnboardingHost } from '@/core/importer/host';
import { areaOfPath, rememberAreaModule } from '@/core/modules/areas';
import { Toaster, useMediaQuery } from '@/ui';
import { NoticeHost } from './NoticeHost';
import { FocusWatcher } from './FocusWatcher';
import { NotificationCenter } from './NotificationCenter';
import { ReminderPrompt } from './ReminderPrompt';
import { ResumeTracker } from './ResumeTracker';
import { SupporterEffects } from './SupporterEffects';
import { SetupHost } from './setup/SetupHost';
import { ToolsPanel } from './tools/ToolsPanel';
import { PendingImports } from './PendingImports';
import { UpdateBanner } from './UpdateBanner';
import { DevNotice } from './DevNotice';
import { MeasureHost, SeedBanner } from './devTools';
import { QuickAdd } from './QuickAdd';
import { ShortcutSheet } from './ShortcutSheet';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { watchScrollbarWidth, watchScrolling } from '@/core/shell/scrollbars';
import { watchKeyboard } from '@/core/shell/keyboardInset';
import { getPlatform } from '@/core/platform';
import { watchNoticeAnswers } from '@/core/notifications/nativeAnswers';
import { BottomNav, BOTTOM_AREA_SLOTS } from './BottomNav';
import { MoreSheet } from './MoreSheet';
import { useNavTree } from './useNavItems';
import { useTabTitle } from './useTabTitle';
import { useShortcuts } from './useShortcuts';
import { CockpitBar } from './CockpitBar';
import { CockpitPanel } from './CockpitPanel';
import { COCKPIT_HOME, useCockpit } from './useCockpit';
import { Home } from '@/home/Home';
import { PageContainer } from './PageContainer';
import { KeptOverview } from './KeptOverview';
import { useSnipKey } from '@/tools/screenshot/hotkey';
import { useVoiceKey } from './voice/useVoiceKey';
import { VoiceStatus } from './voice/VoiceStatus';
import styles from './AppShell.module.css';

// The palette (search, assistant, settings index) loads when it is opened for the first time.
const CommandPalette = lazy(() =>
  import('./CommandPalette').then((m) => ({ default: m.CommandPalette })),
);

export function AppShell() {
  const tree = useNavTree();
  const sidebar = useUiStore((s) => s.sidebar);
  const wide = useMediaQuery('(min-width: 1200px)');
  const rail = sidebar === 'narrow' || !wide;
  const setPaletteOpen = useUiStore((s) => s.setPaletteOpen);
  const paletteOpen = useUiStore((s) => s.paletteOpen);
  // Mounted from the first opening on (state adjusted during render, like Dialog).
  const [paletteSeen, setPaletteSeen] = useState(false);
  if (paletteOpen && !paletteSeen) setPaletteSeen(true);
  const setQuickAddOpen = useUiStore((s) => s.setQuickAddOpen);

  // Phone keyboard: `--kb-inset` + keeping a focused add field in view (core/shell/keyboardInset.ts).
  useEffect(() => watchKeyboard(), []);
  // Scrollbars appear while an area scrolls (core/shell/scrollbars.ts).
  useEffect(() => watchScrolling(), []);
  // A classic scrollbar's width, so the content keeps the top bar's right edge (core/shell/scrollbars.ts).
  useEffect(() => watchScrollbarWidth(), []);

  const [moreOpen, setMoreOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  useNativeShare();
  // Android: „Erledigt“ / „+15 Min“ tapped on a reminder notice (core/notifications/nativeAnswers.ts).
  useEffect(() => watchNoticeAnswers(getPlatform().share), []);
  useLaunchOpen();
  useShortcuts();
  useTabTitle();
  useVoiceKey();
  // Windows app: the system-wide snip key of the screenshot tool (off unless set).
  useSnipKey();
  useCockpit();
  // Cockpit: the overview alone, full width; modules open in a panel on top (CockpitPanel).
  const cockpit = useUiStore((s) => s.cockpit);
  // The overview: the home route's page, and always under the cockpit (a module opens in the panel on top).
  const showHome = cockpit || location.pathname === COCKPIT_HOME;
  // Kept mounted, hidden, once it has been shown: the way back from a module finds its cards, DOM and state.
  const [homeSeen, setHomeSeen] = useState(showHome);
  if (showHome && !homeSeen) setHomeSeen(true);
  // One element per scope: a navigation re-renders the shell, not the (hidden) overview.
  const home = useMemo(
    () => (
      <PageContainer variant={cockpit ? 'full' : 'wide'}>
        <Home cockpit={cockpit} />
      </PageContainer>
    ),
    [cockpit],
  );
  const kept = homeSeen ? (
    <KeptOverview key="home" shown={showHome}>
      {home}
    </KeptOverview>
  ) : null;

  // Global shortcuts: Ctrl/Cmd+K opens the command palette, Ctrl/Cmd+. the tools, Alt+Home goes home.
  // A layout effect, like useShortcuts: the listener is there when the first frame is painted (Home renders
  // with the shell), so a key pressed right after load is not lost before a passive effect runs.
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(!useUiStore.getState().paletteOpen);
      } else if ((e.ctrlKey || e.metaKey) && e.key === '.') {
        // Ctrl/Cmd+. toggles the tools sheet.
        e.preventDefault();
        const ui = useUiStore.getState();
        if (ui.toolsOpen) ui.closeTools();
        else ui.openTools();
      } else if (e.altKey && e.key === 'Home') {
        e.preventDefault();
        void navigate('/');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setPaletteOpen, navigate]);

  // PWA shortcuts: "Suchen" (`/?search=1`) opens the palette, "Schnell erfassen" the capture sheet.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('search')) {
      setPaletteOpen(true);
      void navigate(location.pathname, { replace: true });
    } else if (params.get('capture')) {
      // PWA / Android shortcut "Schnell erfassen" (`/?capture=1`).
      setQuickAddOpen(true);
      void navigate(location.pathname, { replace: true });
    } else if (params.get('cockpit')) {
      // `/?cockpit=1`: straight into the cockpit (screenshots, a launcher shortcut).
      useUiStore.getState().setCockpit(true);
      void navigate(COCKPIT_HOME, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on the first render of the shell
  }, []);

  // The module visited last in an area is where the area page leads next time.
  useEffect(() => {
    const area = areaOfPath(tree, location.pathname);
    const item = area?.items.find(
      (i) => location.pathname === i.to || location.pathname.startsWith(`${i.to}/`),
    );
    if (area && item) rememberAreaModule(area.id, item.to);
  }, [tree, location.pathname]);

  // Move focus to the main region on navigation (screen readers / keyboard users); in the cockpit
  // the panel takes focus itself. A layout effect, so a page's own focus (`?new=1` focuses the
  // create field) still comes after it when the page renders at once (code already loaded).
  useLayoutEffect(() => {
    if (!cockpit) document.getElementById('main')?.focus({ preventScroll: true });
  }, [location.pathname, cockpit]);

  const overflowAreas = tree.areas.slice(BOTTOM_AREA_SLOTS);
  // A focus screen (`/<module>/focus/…`) shows one thing: no menus, no quick add, no banners.
  const focusing = isFocusPath(location.pathname) || cockpit;

  return (
    <div
      className={styles.shell}
      data-rail={rail}
      data-focus={focusing ? 'true' : undefined}
      data-cockpit={cockpit ? 'true' : undefined}
    >
      <a href="#main" className={styles.skip}>
        {t.nav.skipToContent}
      </a>

      {focusing ? null : (
        <aside className={styles.sidebar} data-testid="sidebar">
          <Sidebar tree={tree} rail={rail} canExpand={wide} />
        </aside>
      )}

      <div className={styles.col}>
        {focusing ? null : (
          <>
            <TopBar />
            {/* Dev-Preview: once per session, in the flow (X1); afterwards only the badge in the top bar. */}
            <DevNotice />
            <SafeModeBanner />
            <UpdateBanner />
            <PendingImports />
            {SeedBanner ? (
              <Suspense fallback={null}>
                <SeedBanner />
              </Suspense>
            ) : null}
          </>
        )}
        <main id="main" tabIndex={-1} className={styles.main}>
          {/* The overview is drawn here, not by the index route (that one is empty): one element at one place for the
              page and the cockpit, so switching the cockpit keeps its cards, their state and live queries, instead of
              building the whole page up again. Once shown it stays mounted, hidden, while a module is open, and comes
              after the module's page there (the first `main h1` and page container are the module's). The keys let
              React keep it in place when the cockpit switches the order: the other slot is a new element each time. */}
          {cockpit
            ? [
                kept,
                <CockpitPanel key="panel" open={location.pathname !== COCKPIT_HOME}>
                  <Outlet />
                </CockpitPanel>,
              ]
            : [<Outlet key="page" />, kept]}
        </main>
      </div>

      {cockpit ? <CockpitBar /> : null}
      {focusing && !cockpit ? null : (
        <>
          {cockpit ? null : <BottomNav tree={tree} onMore={() => setMoreOpen(true)} />}
          <QuickAdd />
          <ShortcutSheet />
          <MoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} areas={overflowAreas} />
          {paletteSeen ? (
            <Suspense fallback={null}>
              <CommandPalette />
            </Suspense>
          ) : null}
          <VoiceStatus />
          <ToolsPanel />
          <OnboardingHost />
          <SetupHost />
        </>
      )}
      <FocusWatcher />
      <ReminderPrompt />
      <NotificationCenter />
      <ResumeTracker />
      <SupporterEffects />
      <NoticeHost />
      {MeasureHost ? (
        <Suspense fallback={null}>
          <MeasureHost />
        </Suspense>
      ) : null}
      <Toaster />
    </div>
  );
}
