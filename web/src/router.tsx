import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  type ReactElement,
  type ReactNode,
} from 'react';
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useParams,
  useRoutes,
  type RouteObject,
} from 'react-router';
import { lazyComponent, preloadComponent } from '@/core/modules/lazy';
import { loadModuleStates, useModuleStates, type ModuleStates } from '@/core/modules/activation';
import { offerEnableModule } from '@/core/modules/offerEnable';
import { getManifest } from '@/core/modules/registry';
import { appOnlyManifests, availableManifests } from '@/core/modules/available';
import { areaTarget, buildNavTree, type NavArea } from '@/core/modules/areas';
import { t } from '@/strings';
import { useUiStore } from '@/stores/ui';
import { AppShell } from '@/layout/AppShell';
import { ComponentSheet } from '@/layout/devTools';
import { frameVariant } from '@/core/modules/frame';
import { AreaFrame, ModulePageFallback } from '@/layout/AreaFrame';
import { LoadedModuleStates } from '@/layout/useNavItems';
import { BUSY_WAIT_MS, pageBusy } from '@/layout/navPreload';
import { EmptyState, NoReadAid } from '@/ui';
import { PageContainer, PageFallback } from '@/layout/PageContainer';
import { NotFound } from '@/pages/NotFound';
import { lazyOnline } from '@/core/net/OnlineChunk';

import { ModuleErrorBoundary } from '@/layout/ModuleErrorBoundary';

// Pages that a start rarely needs load on first visit (still precached, so they work offline; without a
// service worker and offline, `lazyOnline` shows a calm note instead of an error screen).
// Settings load the same way but right after the start too (`preloadSettings`): out of the start bundle
// (about 60 KB gzip, docs/perf/CLICK-TO-CONTENT-2026-11.md), and offline client-side navigation into them
// still works without a worker once the app has been open a moment.
import { legacySettingsRoutes } from '@/pages/settings/legacyRoutes';
const loadSettings = () => import('@/pages/settings/SettingsLayout');

const SettingsLayout = lazyOnline<object>(() =>
  loadSettings().then((m) => ({ default: m.SettingsLayout })),
);
const SettingsIndex = lazyOnline<object>(() =>
  loadSettings().then((m) => ({ default: m.SettingsIndex })),
);
const ModuleSettingsRoute = lazyOnline<object>(() =>
  loadSettings().then((m) => ({ default: m.ModuleSettingsRoute })),
);
const CategoryPage = lazyOnline<object>(() =>
  loadSettings().then((m) => ({ default: m.CategoryPage })),
);
export const preloadSettings = (): void =>
  void Promise.all([
    SettingsLayout.preload(),
    SettingsIndex.preload(),
    ModuleSettingsRoute.preload(),
    CategoryPage.preload(),
  ]);
const ModuleLibrary = lazyOnline<object>(() =>
  import('@/pages/ModuleLibrary').then((m) => ({ default: m.ModuleLibrary })),
);
const LibraryDetail = lazyOnline<object>(() =>
  import('@/pages/library/LibraryDetail').then((m) => ({ default: m.LibraryDetail })),
);
const ToolLibrary = lazyOnline<object>(() =>
  import('@/pages/ToolLibrary').then((m) => ({ default: m.ToolLibrary })),
);
const ModelsHub = lazyOnline<object>(() =>
  import('@/pages/models/ModelsHub').then((m) => ({ default: m.ModelsHub })),
);
const TrainingGround = lazyOnline<object>(() =>
  import('@/pages/models/training/TrainingGround').then((m) => ({ default: m.TrainingGround })),
);
const OAuthCallback = lazyOnline<object>(() =>
  import('@/pages/OAuthCallback').then((m) => ({ default: m.OAuthCallback })),
);
const ToolSolo = lazy(() =>
  import('@/layout/tools/ToolSolo').then((m) => ({ default: m.ToolSolo })),
);
const ShareTarget = lazyOnline<object>(() =>
  import('@/pages/ShareTarget').then((m) => ({ default: m.ShareTarget })),
);

const page = (node: ReactNode) => <Suspense fallback={<PageFallback />}>{node}</Suspense>;

/**
 * A switched-off module's address: to the library, with the one toast „Name“ ist ausgeschaltet. – which can
 * switch it on right there and then opens the address that was asked for (QA round 7, E3).
 */
function ModuleDisabled({ moduleId }: { moduleId: string }) {
  const navigate = useNavigate();
  const { pathname, search, hash } = useLocation();
  const shown = useRef(false);
  useEffect(() => {
    // StrictMode runs the effect twice on the same component; the ref keeps it to one toast.
    if (shown.current) return;
    shown.current = true;
    const target = `${pathname}${search}${hash}`;
    // Only once the module really is on (never in safe mode, where everything stays off): no loop back to here.
    offerEnableModule(
      moduleId,
      t.errors.moduleDisabled(getManifest(moduleId)?.name ?? moduleId),
      async () => {
        if ((await loadModuleStates())[moduleId]) void navigate(target);
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for the address that was asked for
  }, []);
  return <Navigate to="/library" replace />;
}

/**
 * The address of a module only the apps have (on the web): a page that says so, in one sentence, instead of "Seite
 * nicht gefunden" (QA round 8, W6).
 */
function AppOnly({ name, android }: { name: string; android: boolean }) {
  return (
    <EmptyState title={android ? t.library.appOnlyTitleBoth : t.library.appOnlyTitle}>
      <p>{t.library.appOnlyAddress(name)}</p>
      <Link to="/library">{t.library.appOnlyBack}</Link>
    </EmptyState>
  );
}

/** `/tools/:id` opens the tools sheet on that tool, then leaves the URL behind on the home screen. */
function ToolRoute() {
  const { id } = useParams();
  const openTools = useUiStore((s) => s.openTools);
  useEffect(() => {
    openTools(id ?? null);
  }, [id, openTools]);
  return <Navigate to="/" replace />;
}

/** Area page: no content of its own, it opens the module last used in the area. */
function AreaRedirect({ area }: { area: NavArea }) {
  return <Navigate to={areaTarget(area)} replace />;
}

/** Old paths: retired modules lead to the home screen, merged pages to their new place. */
const LEGACY_REDIRECTS: Readonly<Record<string, string>> = {
  news: '/',
  shopping: '/lists',
  packing: '/lists',
  launcher: '/bookmarks?view=links',
  contracts: '/vault',
  birthdays: '/people',
  gifts: '/people',
  reminders: '/calendar?tab=reminders',
  system: '/disk?tab=system',
};

/** Credential screens: the reading aid never touches them (DESIGN-SPEC §4c) – the whole frame, head included (C05). */
const NO_READ_AID_MODULES: ReadonlySet<string> = new Set(['vault', 'accounts']);
const wrapReadAid = (id: string, el: ReactElement): ReactElement =>
  NO_READ_AID_MODULES.has(id) ? <NoReadAid>{el}</NoReadAid> : el;

export function buildRoutes(states: ModuleStates): RouteObject[] {
  const moduleRoutes = availableManifests().flatMap((m) =>
    states[m.id]
      ? m.routes.map((r) => {
          const Cmp = lazyComponent(r.component);
          return {
            path: r.path.replace(/^\//, ''),
            element: wrapReadAid(
              m.id,
              <AreaFrame
                key={m.id}
                variant={frameVariant(r.layout ?? m.layout)}
                hue={m.identity.hue}
                route={r.path}
              >
                <ModuleErrorBoundary manifest={m}>
                  <Suspense fallback={<ModulePageFallback manifest={m} />}>
                    <Cmp />
                  </Suspense>
                </ModuleErrorBoundary>
              </AreaFrame>,
            ),
          } satisfies RouteObject;
        })
      : [{ path: `${m.id}/*`, element: <ModuleDisabled moduleId={m.id} /> } satisfies RouteObject],
  );

  const areaRoutes = buildNavTree(availableManifests(), states, undefined).areas.map((area) => ({
    path: area.to.replace(/^\//, ''),
    element: <AreaRedirect area={area} />,
  }));

  return [
    // A tool detached from the panel into its own window: no shell around it.
    { path: 'tool/:id', element: page(<ToolSolo />) },
    {
      element: <AppShell />,
      children: [
        // The overview: the shell draws it at `/` (one instance with the cockpit, `layout/AppShell.tsx`); the route
        // stays so that `/` matches.
        { index: true, element: null },
        {
          path: 'library',
          element: (
            <PageContainer key="ModuleLibrary" variant="wide">
              {page(<ModuleLibrary />)}
            </PageContainer>
          ),
        },
        {
          path: 'library/:moduleId',
          element: (
            <PageContainer key="LibraryDetail" variant="wide">
              {page(<LibraryDetail />)}
            </PageContainer>
          ),
        },
        {
          path: 'tools',
          element: (
            <PageContainer key="ToolLibrary" variant="wide">
              {page(<ToolLibrary />)}
            </PageContainer>
          ),
        },
        { path: 'tools/:id', element: <ToolRoute /> },
        {
          path: 'models',
          element: (
            <PageContainer key="ModelsHub" variant="wide">
              {page(<ModelsHub />)}
            </PageContainer>
          ),
        },
        {
          path: 'models/training',
          element: (
            <PageContainer key="TrainingGround" variant="wide">
              {page(<TrainingGround />)}
            </PageContainer>
          ),
        },
        {
          path: 'oauth/callback',
          element: (
            <PageContainer key="OAuthCallback" variant="narrow">
              {page(<OAuthCallback />)}
            </PageContainer>
          ),
        },
        {
          path: 'share',
          element: (
            <PageContainer key="ShareTarget" variant="narrow">
              {page(<ShareTarget />)}
            </PageContainer>
          ),
        },
        {
          path: 'settings',
          element: (
            <PageContainer key="Settings" variant="wide">
              {page(<SettingsLayout />)}
            </PageContainer>
          ),
          children: [
            { index: true, element: page(<SettingsIndex />) },
            { path: 'modules/:moduleId', element: page(<ModuleSettingsRoute />) },
            { path: ':category', element: page(<CategoryPage />) },
          ],
        },
        // Old German addresses redirect for good (bookmarks, deep links), outside the lazy layout:
        // see `legacyRoutes.tsx`.
        ...legacySettingsRoutes(),
        ...(ComponentSheet
          ? [
              {
                path: 'dev/components',
                element: (
                  <PageContainer key="ComponentSheet" variant="content">
                    <Suspense fallback={<PageFallback />}>
                      <ComponentSheet />
                    </Suspense>
                  </PageContainer>
                ),
              } satisfies RouteObject,
            ]
          : []),
        ...areaRoutes,
        ...moduleRoutes,
        ...appOnlyManifests().map(
          (m) =>
            ({
              path: `${m.id}/*`,
              element: (
                <AppOnly name={m.name} android={m.platforms?.includes('android') === true} />
              ),
            }) satisfies RouteObject,
        ),
        ...Object.entries(LEGACY_REDIRECTS).flatMap(([from, to]) => [
          { path: from, element: <Navigate to={to} replace /> },
          { path: `${from}/*`, element: <Navigate to={to} replace /> },
        ]),
        {
          path: '*',
          element: (
            <PageContainer>
              <NotFound />
            </PageContainer>
          ),
        },
      ],
    },
  ];
}

/** Runs the loaders one at a time in idle slots (a 2 s timeout each, so a busy page still gets them); stops on cleanup. */
function preloadWhenIdle(loaders: readonly (() => void)[]): () => void {
  // e2e hook: tests of the loading card need page code that is not there yet.
  if ((window as unknown as { __tmNoPreload?: boolean }).__tmNoPreload) return () => undefined;
  let next = 0;
  let cancel: (() => void) | undefined;
  const began = performance.now();
  const step = () => {
    // Not while a region still builds up (the overview's grid at the start, `layout/navPreload.ts`): measured at 4×, the
    // page code parsed in the start's idle gaps held the overview's grid back by about a second (QA 8, Z1).
    if (pageBusy() && performance.now() - began < BUSY_WAIT_MS) {
      schedule();
      return;
    }
    const load = loaders[next++];
    if (!load) return;
    load();
    schedule();
  };
  const schedule = () => {
    const idle = window.requestIdleCallback?.bind(window);
    if (idle) {
      const id = idle(step, { timeout: 2000 });
      cancel = () => window.cancelIdleCallback(id);
    } else {
      const id = window.setTimeout(step, 300);
      cancel = () => window.clearTimeout(id);
    }
  };
  schedule();
  return () => cancel?.();
}

export function AppRoutes() {
  const states = useModuleStates();
  const routes = useMemo(() => (states ? buildRoutes(states) : null), [states]);
  // Routes are only known once module states are loaded; avoids a redirect flash on deep links.
  const element = useRoutes(routes ?? []);
  // After the first paint, while the browser is idle: the settings code (or after 2 s at the latest), the library
  // pages, then the page code of every switched-on module, one per idle slot. A first click in the side bar then finds its page loaded
  // instead of showing the loading card while it fetches and parses (docs/perf/CLICK-TO-CONTENT-2026-11.md).
  useEffect(() => {
    if (!states) return;
    // The library pages are precached like the settings, so an idle preload never fails with a worker in
    // place; without one and offline it fails silently (`lazyOnline.preload`) like the first click would.
    const loaders = [
      preloadSettings,
      () => void ModuleLibrary.preload(),
      () => void ToolLibrary.preload(),
      () => void LibraryDetail.preload(),
      () => void ModelsHub.preload(),
      ...availableManifests()
        .filter((m) => states[m.id])
        .flatMap((m) => m.routes.map((r) => () => void preloadComponent(r.component))),
    ];
    return preloadWhenIdle(loaders);
  }, [states]);
  return routes ? (
    <LoadedModuleStates.Provider value={states}>{element}</LoadedModuleStates.Provider>
  ) : (
    <p role="status" className="sr-only">
      …
    </p>
  );
}
