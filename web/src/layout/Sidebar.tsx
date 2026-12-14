import { useEffect, useMemo, useState, type ReactNode, type SyntheticEvent } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router';
import { setFavourite, useStoredFavourites } from '@/core/settings/nav';
import { areaOfPath, type NavArea, type NavItem, type NavTree } from '@/core/modules/areas';
import { t } from '@/strings';
import { useUiStore } from '@/stores/ui';
import { Icon, Logo, OverlayScroll, Wordmark } from '@/ui';
import { useNewChangelog } from '@/core/changelog/useNewChangelog';
import { useClockOn } from '@/core/settings/clock';
import { LogoClock } from './LogoClock';
import { NewDot } from './NewDot';
import { SupporterBadge } from './SupporterBadge';
import { navTarget, navTargets, OVERVIEW, preloadPath, preloadPathsWhenIdle } from './navPreload';
import styles from './Sidebar.module.css';

interface Props {
  tree: NavTree;
  /** 64 px icon rail instead of the 260 px sidebar. */
  rail: boolean;
  /** The rail is forced by the viewport width, so there is nothing to expand to. */
  canExpand: boolean;
}

/**
 * The favourites as a sunken track of grey icon chips; the current module's chip is raised (Identity 4.0, 0b-R).
 * They are set with the pin on a module's row below, or in Settings → Darstellung → Favoriten.
 */
function FavouriteBar({ items }: { items: NavItem[] }) {
  const { pathname } = useLocation();
  return (
    <>
      <h2 className={styles.heading}>{t.nav.favourites}</h2>
      <ul className={styles.favbar}>
        {items.map((i) => (
          <li key={i.to} className={styles.fav}>
            <Link
              to={i.to}
              className={styles.favLink}
              data-hue={i.hue}
              aria-label={i.label}
              title={i.label}
              aria-current={
                pathname === i.to || pathname.startsWith(`${i.to}/`) ? 'page' : undefined
              }
            >
              <Icon name={i.icon} size={20} />
              {/* The name under the icon (QA round 7, E5): without a mouse a bare icon said nothing. */}
              <span className={styles.favName}>{i.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

/** U01: the favourites' room while the setting is read, so the module list below does not move down when they come. */
function FavouritesPending() {
  return (
    <div className={styles.favPending} aria-hidden="true" data-testid="favourites-pending">
      <p className={styles.heading}>{t.nav.favourites}</p>
      <div className={styles.favbar}>
        <span className={styles.fav}>
          {/* The same height as a named chip (icon + name), so nothing moves when the favourites come. */}
          <span className={styles.favLink}>
            <span className={styles.favIconRoom} />
            <span className={styles.favName}>&nbsp;</span>
          </span>
        </span>
      </div>
    </div>
  );
}

function ItemRow({
  item,
  favourite,
  shown,
}: {
  item: NavItem;
  favourite: boolean;
  /** Ids of the favourites currently shown (basis of a toggle). */
  shown: string[];
}) {
  const toast = useUiStore((s) => s.toast);
  const id = item.moduleId;
  return (
    <li className={styles.row} data-area={item.area} data-hue={item.hue}>
      <NavLink to={item.to} className={styles.link}>
        <Icon name={item.icon} />
        <span>{item.label}</span>
      </NavLink>
      {id ? (
        <button
          type="button"
          className={styles.pin}
          aria-pressed={favourite}
          aria-label={
            favourite ? t.nav.removeFavourite(item.label) : t.nav.addFavourite(item.label)
          }
          title={favourite ? t.nav.removeFavourite(item.label) : t.nav.addFavourite(item.label)}
          onClick={() => {
            void setFavourite(id, shown).then((changed) => {
              if (!changed) toast(t.nav.favouritesFull);
            });
          }}
        >
          <Icon name="pin" size={16} />
        </button>
      ) : null}
    </li>
  );
}

/**
 * Whether an area shows its modules (F06): what the user chose by hand, else open only for the area of the current
 * page – so the list fits a 1080 screen. A hand choice (opened or folded) wins over the default.
 */
export function areaOpen(id: string, active: boolean, open: string[], closed: string[]): boolean {
  if (closed.includes(id)) return false;
  return open.includes(id) || active;
}

/** One area: a head that folds it; the open one is a raised group with its modules. */
function AreaGroup({ area, shown, active }: { area: NavArea; shown: string[]; active: boolean }) {
  const closed = !useUiStore((s) => areaOpen(area.id, active, s.openAreas, s.closedAreas));
  const toggle = useUiStore((s) => s.toggleAreaOpen);
  const listId = `area-${area.id}`;
  return (
    <section className={styles.group} data-area={area.id}>
      <button
        type="button"
        className={styles.groupHead}
        aria-expanded={!closed}
        aria-controls={listId}
        aria-label={t.nav.toggleArea(area.label)}
        onClick={() => toggle(area.id, !closed)}
      >
        <span>{area.label}</span>
        <span className={styles.chevron} data-open={!closed}>
          <Icon name="chevronRight" size={16} />
        </span>
      </button>
      {closed ? null : (
        <ul id={listId} className={styles.list}>
          {area.items.map((i) => (
            <ItemRow
              key={i.to}
              item={i}
              favourite={i.moduleId ? shown.includes(i.moduleId) : false}
              shown={shown}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * An icon of the collapsed rail: the name is the accessible name and a tooltip drawn from it in CSS (on hover and on
 * keyboard focus, which a `title` never shows); nothing else takes width.
 */
function RailLink({
  to,
  icon,
  label,
  active,
  area,
  dot,
  first,
}: {
  to: string;
  icon: NavItem['icon'];
  label: string;
  active: boolean;
  area?: NavItem['area'];
  dot?: boolean;
  /** Home, set off from the areas below it. */
  first?: boolean;
}) {
  return (
    <li data-area={area} className={first ? styles.railFirst : undefined}>
      <Link
        to={to}
        className={styles.railLink}
        aria-current={active ? 'page' : undefined}
        aria-label={label}
        data-rail-link
      >
        <Icon name={icon} />
        {dot ? <NewDot floating /> : null}
      </Link>
    </li>
  );
}

/**
 * Escape hides the name of the rail icon under the pointer or the focus (WCAG 1.4.13: a tooltip can be dismissed
 * without moving pointer or focus); it comes back when the pointer leaves the icon or the focus moves on.
 */
function useRailTipEscape(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const focused = document.activeElement?.closest<HTMLElement>('[data-rail-link]');
      const hovered = [...document.querySelectorAll<HTMLElement>('[data-rail-link]')].filter((el) =>
        el.matches(':hover'),
      );
      for (const el of new Set([...(focused ? [focused] : []), ...hovered])) {
        el.dataset.tipOff = '';
        const back = () => {
          delete el.dataset.tipOff;
          el.removeEventListener('pointerleave', back);
          el.removeEventListener('blur', back);
        };
        el.addEventListener('pointerleave', back);
        el.addEventListener('blur', back);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [on]);
}

/**
 * A part of the sidebar that only one of its two forms shows (the rail's area icons, the wide sidebar's favourites and
 * areas): mounted once it was shown, then kept and only hidden, so folding and unfolding swaps no DOM (resize phase 2,
 * package 4: removing the old tree took the focused toggle with it and forced a style pass of the page). The wrapper
 * takes no box (`display: contents`); `hidden` takes the part out of layout and of the accessibility tree.
 */
function Part({
  shown,
  eager = false,
  children,
}: {
  shown: boolean;
  /** Mounted from the start (the rail's few icons), so the first fold mounts nothing either. */
  eager?: boolean;
  children: ReactNode;
}) {
  const [seen, setSeen] = useState(shown || eager);
  if (shown && !seen) setSeen(true);
  if (!seen && !shown) return null;
  return (
    <div className={styles.part} hidden={!shown}>
      {children}
    </div>
  );
}

/**
 * A footer entry (Bibliothek, Einstellungen, the fold toggle) in both forms: one element whose class and name follow
 * the form; in the rail the word is hidden and the name is the tooltip (`aria-label`, drawn in CSS).
 */
function FooterLink({
  to,
  icon,
  label,
  rail,
  extra,
}: {
  to: string;
  icon: NavItem['icon'];
  label: string;
  rail: boolean;
  /** Beside the word in the wide form, a dot on the icon in the rail. */
  extra?: { word: ReactNode; dot: boolean };
}) {
  return (
    <li className={rail ? undefined : styles.row}>
      <NavLink
        to={to}
        className={rail ? styles.railLink : styles.link}
        aria-label={rail ? label : undefined}
        data-rail-link={rail ? '' : undefined}
      >
        <Icon name={icon} />
        <span hidden={rail}>{label}</span>
        {extra ? rail ? extra.dot ? <NewDot floating /> : null : extra.word : null}
      </NavLink>
    </li>
  );
}

export function Sidebar({ tree, rail, canExpand }: Props) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const setSidebar = useUiStore((s) => s.setSidebar);
  const newChanges = useNewChangelog();
  const shown = tree.favourites.flatMap((i) => (i.moduleId ? [i.moduleId] : []));
  const activeArea = areaOfPath(tree, pathname)?.id;
  const clockOn = useClockOn();
  const favouritesReady = useStoredFavourites().ready;
  useRailTipEscape(rail);

  // Page code before the click (QA round 8, Z4): every module of the side bar while the app is idle, a few at a time,
  // and the one under the pointer, the focus or the finger at once (a first visit then shows no loading card).
  const targets = useMemo(() => navTargets(tree), [tree]);
  const targetsKey = targets.join(' ');
  // The overview first: a start in a module then finds its cards' code on the way there (QA 8, Z2).
  useEffect(() => preloadPathsWhenIdle([OVERVIEW, ...targets]), [targetsKey]); // eslint-disable-line react-hooks/exhaustive-deps -- the paths, not the tree's identity
  const preloadFrom = (e: SyntheticEvent) => {
    const href = (e.target as Element).closest?.('a[href]')?.getAttribute('href');
    if (href) void preloadPath(navTarget(tree, href), true);
  };
  const preloadOn = {
    onPointerOver: preloadFrom,
    onFocus: preloadFrom,
    onPointerDown: preloadFrom,
  };

  // One tree for both forms: the brand, the footer and the toggle are the same elements in the rail and the wide
  // sidebar (class and name follow `rail`), the parts only one form shows are kept and hidden (`Part`). The toggle
  // keeps the focus across the switch.
  const link = (
    <a
      className={rail ? `${styles.brand} ${styles.brandTile}` : styles.brand}
      href="/"
      aria-label={t.nav.homeAria}
      onClick={(e) => {
        e.preventDefault();
        void navigate('/');
      }}
    >
      <span className={styles.part} hidden={!rail}>
        <Logo tile />
      </span>
      <span className={styles.part} hidden={rail}>
        <Wordmark height={44} title={t.appName} />
      </span>
    </a>
  );
  // The clock sits next to the home link, not in it: it opens the Uhr module (while that is on) or nothing.
  const brand = clockOn ? (
    <div className={rail ? styles.brandRail : styles.brandRow}>
      {link}
      <LogoClock variant={rail ? 'rail' : 'wide'} />
    </div>
  ) : (
    link
  );

  return (
    <>
      {brand}
      <Part shown={!rail}>
        <SupporterBadge placement="sidebar" />
        <nav aria-label={t.nav.main} className={styles.nav} {...preloadOn}>
          {tree.favourites.length > 0 ? (
            <FavouriteBar items={tree.favourites} />
          ) : favouritesReady ? null : (
            <FavouritesPending />
          )}
          <OverlayScroll>
            <ul className={styles.list}>
              <li className={styles.row}>
                <NavLink to="/" end className={`${styles.link} ${styles.home}`}>
                  <Icon name="home" />
                  <span>{t.nav.home}</span>
                </NavLink>
              </li>
            </ul>
            {tree.areas.map((a) => (
              <AreaGroup key={a.id} area={a} shown={shown} active={a.id === activeArea} />
            ))}
          </OverlayScroll>
        </nav>
      </Part>
      <Part shown={rail} eager>
        <nav aria-label={t.nav.main} className={styles.nav} {...preloadOn}>
          <ul className={styles.list}>
            <RailLink to="/" icon="home" label={t.nav.home} active={pathname === '/'} first />
            {tree.areas.map((a) => (
              <RailLink
                key={a.id}
                to={a.to}
                icon={a.icon}
                label={a.label}
                area={a.id}
                active={activeArea === a.id}
              />
            ))}
          </ul>
        </nav>
      </Part>
      <ul className={`${styles.list} ${styles.footer}`}>
        <FooterLink to="/library" icon="grid" label={t.nav.library} rail={rail} />
        <FooterLink
          to="/settings"
          icon="settings"
          label={t.nav.settings}
          rail={rail}
          extra={{
            dot: newChanges,
            // A word, not a dot (QA round 7, E2): the dot alone did not say what is new.
            word: newChanges ? (
              <span className={styles.newWord} data-testid="settings-new">
                {t.about.changes.fresh}
              </span>
            ) : null,
          }}
        />
        {!rail || canExpand ? (
          <li className={rail ? undefined : styles.row}>
            <button
              type="button"
              className={rail ? styles.railLink : styles.link}
              aria-label={rail ? t.nav.expandSidebar : undefined}
              data-rail-link={rail ? '' : undefined}
              onClick={(e) => {
                // The same element in both forms: a tooltip hidden with Escape in the rail shows again next time.
                delete e.currentTarget.dataset.tipOff;
                setSidebar(rail ? 'wide' : 'narrow');
              }}
            >
              <Icon name={rail ? 'panelOpen' : 'panelClose'} />
              <span hidden={rail}>{t.nav.collapseSidebar}</span>
            </button>
          </li>
        ) : null}
      </ul>
    </>
  );
}
