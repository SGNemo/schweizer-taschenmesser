import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router';
import { logLine } from '@/core/diagnostics/errorLog';
import { RevealScope } from '@/core/focus/reveal';
import { isFocusPath } from '@/core/focus/path';
import { areaOfPath } from '@/core/modules/areas';
import { availableManifests } from '@/core/modules/available';
import { ModuleIdentityContext } from '@/core/modules/identityContext';
import { t } from '@/strings';
import { PAGE_SLOW_MS, PAGE_STUCK_MS } from './PageLoadingCard';
import { moduleSettingsPath } from '@/pages/settings/modulePath';
import { tComfort } from '@/strings.comfort';
import { Dialog, HeadSurface, Icon, PHONE_QUERY, SettingsLink, useMediaQuery } from '@/ui';
import {
  EMPTY_HERO,
  HeroContext,
  HeroControlsContext,
  useHeroTargets,
  type HeroArea,
  type HeroControls,
  type HeroTargets,
} from '@/core/shell/heroContext';
import { HeroFigure } from '@/ui/identity';
import {
  SIGNATURE_SLOTS,
  type ModuleManifest,
  type ModuleHue,
  type PageLayout,
} from '@/core/modules/types';
import { useFigureHold } from './figureHold';
import { readHeadRoom, writeHeadRoom } from './headRoom';
import { useFirstReadHold } from './firstReadHold';
import { PageContainer, PageFallback } from './PageContainer';
import { useModuleHeadline } from './useModuleHeadline';
import { useNavTree } from './useNavItems';
import { usePageMark } from './pageMark';
import styles from './AreaFrame.module.css';
import sheetStyles from './SheetList.module.css';

/** One stable ref callback per hero area (a new function would re-run every portal on every render). */
function useTarget(
  area: HeroArea,
  setTargets: Dispatch<SetStateAction<HeroTargets>>,
): (el: HTMLElement | null) => void {
  return useCallback(
    (el: HTMLElement | null) => setTargets((c) => (c[area] === el ? c : { ...c, [area]: el })),
    [area, setTargets],
  );
}

/**
 * The gear of the module whose page this is: straight to its settings section; a module without one (Gerätestatus,
 * Dieser PC) leads to its card in the library, where it is switched on and off. Every module has the gear, so it
 * stands at one place in every head (QA 7 K1).
 */
function ModuleSettingsLink({ pathname }: { pathname: string }) {
  const manifest = availableManifests().find(
    (m) => pathname === `/${m.id}` || pathname.startsWith(`/${m.id}/`),
  );
  if (!manifest) return null;
  const to = moduleSettingsPath(manifest) ?? `/library#module-${manifest.id}`;
  return <SettingsLink to={to} label={tComfort.get().gear.module} />;
}

/** The fallback tells the frame that the page's chunk is still loading. */
const PageLoadingContext = createContext<((loading: boolean) => void) | undefined>(undefined);

/**
 * Suspense fallback of a module page inside the frame (U01): while the module's chunk loads, the head already holds a
 * line in the title's place (the module's name, not a heading: tests and the reader wait for the page's own h1), so
 * the title row has its final height from the first paint and nothing below it moves when the page arrives. The name is read
 * at render time (a language switch shows the new one).
 */
export function ModulePageFallback({ manifest }: { manifest: ModuleManifest }) {
  const hero = useHeroTargets();
  const setLoading = useContext(PageLoadingContext);
  useLayoutEffect(() => {
    setLoading?.(true);
    return () => setLoading?.(false);
  }, [setLoading]);
  // A page that is still not there is worth a line in the diagnostics log: the module id only, never a path.
  const { id } = manifest;
  useEffect(() => {
    const timer = setTimeout(
      () => logLine('warn', `module-${id}`, 'page still loading after 15 s'),
      PAGE_STUCK_MS,
    );
    return () => clearTimeout(timer);
  }, [id]);
  return (
    <>
      {hero?.title
        ? createPortal(
            <p className={styles.titlePlaceholder} aria-hidden="true">
              {manifest.name}
            </p>,
            hero.title,
          )
        : null}
      <PageFallback delay={PAGE_SLOW_MS} />
    </>
  );
}

/**
 * The module frame (Identity 4.0, docs/design/MODULE-IDENTITY.md "4.0"): every module page sits in it. The head is
 * one **title row** in the width of the content (plate, eyebrow "area · context", the page's h1, one figure with its
 * context line and, on the desktop, the page's actions with the one filled module action) with the page's tabs at its
 * lower edge; it stays at the top while the page scrolls. Two variants: `standard` (plain surface, no pattern, no
 * signature slot) and `stage` (weather, music: the same title row above a stage with backdrop, figure and signature).
 * The area's other modules are no row of their own: on the desktop the sidebar lists them; on the phone the title is
 * the switch (QA 7 HD4), a sheet with the area's modules. Under a standard head the page's signature block and its strips
 * lie in the page. Outside an area (library, settings, focus screens) it is just the container.
 */
export function AreaFrame({
  variant = 'wide',
  hue,
  route,
  children,
}: {
  /** Width variant of the page (`manifest.layout`, resolved by the router). */
  variant?: PageLayout;
  /** The route's path pattern (`/people/:id`): a stage remembers its room per route (U01). */
  route?: string;
  /** The module's hue for the page container (`data-hue`). */
  hue?: ModuleHue;
  children: ReactNode;
}) {
  const tree = useNavTree();
  const { pathname } = useLocation();
  const area = areaOfPath(tree, pathname);
  const manifest = availableManifests().find(
    (m) => pathname === `/${m.id}` || pathname.startsWith(`/${m.id}/`),
  );
  const [targets, setTargets] = useState<HeroTargets>(EMPTY_HERO);
  const setNotice = useTarget('notice', setTargets);
  const setBackdrop = useTarget('backdrop', setTargets);
  const setTitle = useTarget('title', setTargets);
  const setFigure = useTarget('figure', setTargets);
  const setActions = useTarget('actions', setTargets);
  const setTabs = useTarget('tabs', setTargets);
  const setSignature = useTarget('signature', setTargets);
  const setExtra = useTarget('extra', setTargets);
  // Areas the page has claimed with a HeroSlot (the frame's defaults step back) and the page's title text.
  const [claims, setClaims] = useState<Record<string, number>>({});
  const [titleText, setTitleText] = useState<string>();
  const framed = !!area && !isFocusPath(pathname);
  const id = manifest?.identity;
  // 0b-8: the entry page of a module whose hint above the head or whose stage waits for its first reads
  // (`identity.firstRead`: the weather's hint, the music stage) is painted once those reads are back, so nothing that
  // arrives with them pushes the head and the page down (weather's first visit before: CLS 0.6–0.9).
  const [firstReadHeld, settle, firstReadLate] = useFirstReadHold(
    framed && id?.firstRead && manifest && pathname === `/${manifest.id}` ? pathname : undefined,
  );
  const claimed = (area: HeroArea) => (claims[area] ?? 0) > 0;
  const { figure: headline, pending: headlinePending } = useModuleHeadline(manifest);
  const stage = id?.head === 'stage';
  const slot = id ? SIGNATURE_SLOTS[id.head] : 'none';
  // The sticky module head's room for what is scrolled into view: the content area (desktop) and the document
  // (phone) carry it as an attribute, not as `:has()` over the page (AppShell.module.css, ui/global.css).
  const headMark = framed && !stage ? 'standard' : undefined;
  usePageMark('data-page-head', headMark);
  usePageMark('data-page-head', headMark, 'root');
  const phone = useMediaQuery(PHONE_QUERY);
  // Phone (QA 7 HD4): the sheet of the title's module switch; a new page closes it.
  const [switching, setSwitching] = useState(false);
  const [switchedFrom, setSwitchedFrom] = useState(pathname);
  if (switchedFrom !== pathname) {
    setSwitchedFrom(pathname);
    setSwitching(false);
  }
  // U01 (stage only; the standard title row has one height whatever is in it): while the page loads, the stage
  // keeps the room it took on the last visit of this route. Per layout too: the phone's room differs from the desktop's.
  const routeKey = route ?? manifest?.id;
  const roomKey = routeKey && stage ? `${routeKey}@${phone ? 'phone' : 'wide'}` : undefined;
  // The hold restarts for every route (and layout), so the room is measured only once that route's page is there.
  const [figureHold, setFigureLoading] = useFigureHold(roomKey);
  // The page's chunk is still loading: the frame keeps its default figure back (the pending shape holds the place),
  // since a page that brings its own figure claims the slot only once it is there. Before, the default ("Kontostand")
  // painted for a moment and then gave way to the page's ("Noch frei"): a tap on it was lost with it.
  const [pageLoading, setPageLoadingState] = useState(false);
  const setPageLoading = useCallback(
    (loading: boolean) => {
      setFigureLoading(loading);
      setPageLoadingState(loading);
    },
    [setFigureLoading],
  );
  // A page whose head still waits for a late read keeps the room too (`useKeepHeadRoom`); its own flag, so it never
  // clears the chunk's loading or the other way round.
  const [keptRoom, setKeptRoom] = useState(false);
  const controls = useMemo<HeroControls>(
    () => ({
      claim: (area) => {
        setClaims((c) => ({ ...c, [area]: (c[area] ?? 0) + 1 }));
        return () => setClaims((c) => ({ ...c, [area]: Math.max(0, (c[area] ?? 1) - 1) }));
      },
      setTitle: setTitleText,
      settle,
      late: firstReadLate,
      keepRoom: setKeptRoom,
    }),
    [settle, firstReadLate],
  );
  const remembered = useMemo(() => (roomKey ? readHeadRoom(roomKey) : undefined), [roomKey]);
  const holdRoom = (figureHold || keptRoom) && !!remembered;
  const stageRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = stageRef.current;
    if (figureHold || keptRoom || !framed || !roomKey || !el) return;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    writeHeadRoom(roomKey, el.getBoundingClientRect().height / rem);
  }, [figureHold, keptRoom, framed, roomKey]);
  // Dialogs opened inside the page wear the module's identity in their head (S02, `ui/Dialog`).
  const dialogIdentity = useMemo(
    () =>
      manifest
        ? {
            hue: manifest.identity.hue,
            icon: manifest.icon,
            signature: manifest.identity.signature,
          }
        : undefined,
    [manifest],
  );
  // Eyebrow "area · context": the module's name is the context once the page's title is another one (a sub-page).
  const context = manifest && titleText && titleText !== manifest.name ? manifest.name : undefined;
  // Phone (QA 7 HD4): the area's modules, reached through the title; only where there is another one to switch to.
  const isHere = (to: string) => pathname === to || pathname.startsWith(`${to}/`);
  const switchItems = phone && area && area.items.length > 1 ? area.items : undefined;
  const current = switchItems?.find((i) => isHere(i.to));
  const figure = (
    <div className={styles.figure} data-testid="module-figure">
      <div className={styles.target} ref={setFigure} />
      {headline && !claimed('figure') && !pageLoading ? (
        <div data-testid="module-headline">
          <HeroFigure
            label={headline.label}
            value={headline.value}
            detail={headline.detail}
            type={id?.type}
            sensitive={headline.sensitive}
          />
        </div>
      ) : headlinePending || (headline && !claimed('figure')) ? (
        // U01: an empty figure of the same shape holds the place until the number is there.
        <div
          className={styles.figurePending}
          aria-hidden="true"
          data-testid="module-figure-pending"
        >
          <HeroFigure value={' '} detail={' '} type={id?.type} />
        </div>
      ) : null}
    </div>
  );
  const titleRow = (
    <div className={styles.titleRow} data-testid="module-title-row">
      {manifest ? (
        <span className={styles.plate} aria-hidden="true">
          <Icon name={manifest.icon} size={18} />
        </span>
      ) : null}
      <div className={styles.titleBlock} data-switch={switchItems ? 'true' : undefined}>
        <p className={styles.eyebrow} data-testid="module-eyebrow">
          {area?.label}
          {context ? ` · ${context}` : ''}
        </p>
        <div className={styles.title} ref={setTitle} data-slot="title" />
        {switchItems ? (
          // The title is the switch: this button's hit area covers the whole title block (eyebrow and h1).
          <button
            type="button"
            className={styles.switch}
            aria-label={t.nav.switchModule(current?.label ?? manifest?.name ?? '')}
            aria-haspopup="dialog"
            aria-expanded={switching}
            data-testid="module-switch"
            onClick={() => setSwitching(true)}
          >
            {/* Drawn, not an icon: the switch adds no symbol to the head's stimulus count. */}
            <span className={styles.chevron} aria-hidden="true" />
          </button>
        ) : null}
      </div>
      {stage ? null : figure}
      <div className={styles.actions} data-testid="module-actions">
        <div className={styles.target} ref={setActions} />
        {/* The phone's head holds no control (rule 4); a module's settings stay under Einstellungen → Module. On the
            desktop the places are fixed from the right: gear · ⋯ (kept free when the page has none) · action. */}
        {phone ? null : (
          <span className={styles.morePlace} aria-hidden="true" data-testid="module-more-place" />
        )}
        {phone ? null : <ModuleSettingsLink pathname={pathname} />}
      </div>
    </div>
  );
  // Phone (QA 7 HD4): the sheet the title opens – the area's modules, the current one marked, 44 px rows. It replaces
  // the module row that scrolled sideways under the title row; on the desktop the sidebar lists them.
  const moduleSheet =
    switchItems && area ? (
      <Dialog
        open={switching}
        onClose={() => setSwitching(false)}
        title={t.nav.areaTabs(area.label)}
        identity={null}
      >
        <nav aria-label={t.nav.areaTabs(area.label)} data-testid="module-switch-sheet">
          <ul className={sheetStyles.list}>
            {switchItems.map((i) => (
              <li key={i.to}>
                <Link
                  to={i.to}
                  className={sheetStyles.link}
                  data-hue={i.hue}
                  aria-current={isHere(i.to) ? 'page' : undefined}
                  onClick={() => setSwitching(false)}
                >
                  <Icon name={i.icon} />
                  {i.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </Dialog>
    ) : null;
  // U01: on the module's entry page the row of the tabs is there from the first paint when the manifest says the page
  // has views (`identity.tabs`); the page's code arrives later and must not push the content down.
  const expectTabs = !!id?.tabs && !!manifest && pathname === `/${manifest.id}`;
  const tabs = (
    <div
      className={styles.tabs}
      ref={setTabs}
      data-slot="tabs"
      data-hold={expectTabs ? 'true' : undefined}
    />
  );
  // "Werte ausblenden": the page is one reveal scope (head figure, rows, tiles, charts, dialogs); a new path hides again.
  return (
    <RevealScope resetKey={pathname}>
      <HeroContext.Provider value={framed ? targets : undefined}>
        <HeroControlsContext.Provider value={framed ? controls : undefined}>
          {framed ? (
            <div
              className={`${styles.notice} ${firstReadHeld ? styles.held : ''}`}
              ref={setNotice}
            />
          ) : null}
          {framed && !stage ? (
            <header
              className={`${styles.head} ${firstReadHeld ? styles.held : ''}`}
              aria-busy={firstReadHeld || undefined}
              data-head="standard"
              data-hue={id?.hue}
              data-hue2={id?.hue2}
              data-area={area?.id}
              data-type={id?.type}
              data-signature={id?.signature}
              data-slot={slot}
              data-testid="module-frame"
            >
              <div className={styles.inner} data-width={variant}>
                {titleRow}
                {tabs}
              </div>
            </header>
          ) : null}
          {framed && stage ? (
            // The stage (weather, music; QA 7 W6): the title row stands on the page's plain ground like every head, at
            // the same place (gear and ⋯ at their fixed places); the picture lies below it and carries no row, also
            // not on the phone. The frame draws no mark of its own on the stage: an empty slot takes no room.
            <header
              className={`${styles.stageHead} ${firstReadHeld ? styles.held : ''}`}
              aria-busy={firstReadHeld || undefined}
              data-head="stage"
              data-hue={id?.hue}
              data-hue2={id?.hue2}
              data-area={area?.id}
              data-type={id?.type}
              data-signature={id?.signature}
              data-slot={slot}
              data-testid="module-frame"
            >
              <div className={styles.stageTitle}>
                <div className={styles.inner} data-width={variant}>
                  {titleRow}
                </div>
              </div>
              <HeadSurface
                bleed
                className={styles.stage}
                hue={id?.hue}
                hue2={id?.hue2}
                area={area?.id}
                head="stage"
                shape={id?.shape}
                type={id?.type}
                signature={id?.signature}
                slot={slot}
                backdropRef={setBackdrop}
                testId="module-stage"
              >
                <div className={styles.inner} data-width={variant}>
                  <div
                    className={styles.stageBody}
                    ref={stageRef}
                    data-hold={holdRoom ? 'true' : undefined}
                    style={
                      holdRoom
                        ? ({ '--head-room': `${remembered}rem` } as CSSProperties)
                        : undefined
                    }
                  >
                    {figure}
                    {slot !== 'none' ? (
                      <div
                        className={styles.signature}
                        data-slot={slot}
                        data-testid="module-signature"
                      >
                        <div className={styles.target} ref={setSignature} />
                      </div>
                    ) : null}
                    <div className={styles.extra} ref={setExtra} />
                  </div>
                </div>
              </HeadSurface>
              <div className={styles.stageTabs}>
                <div className={styles.inner} data-width={variant}>
                  {tabs}
                </div>
              </div>
            </header>
          ) : null}
          {moduleSheet}
          <PageContainer variant={variant} hue={hue} held={firstReadHeld} edge="module">
            {framed && !stage ? (
              // Under a standard head: what a page still brings for the signature slot and its strips lies in the
              // page (the area packages decide what stays), never in the head.
              <div
                className={styles.below}
                data-testid="module-below"
                data-hue={id?.hue}
                data-hue2={id?.hue2}
              >
                <div className={styles.target} ref={setSignature} data-slot="signature" />
                <div className={styles.target} ref={setExtra} data-slot="extra" />
              </div>
            ) : null}
            {/* The fallback (U01) and the page both sit inside both providers. */}
            <ModuleIdentityContext.Provider value={dialogIdentity}>
              <PageLoadingContext.Provider value={setPageLoading}>
                {children}
              </PageLoadingContext.Provider>
            </ModuleIdentityContext.Provider>
          </PageContainer>
        </HeroControlsContext.Provider>
      </HeroContext.Provider>
    </RevealScope>
  );
}
