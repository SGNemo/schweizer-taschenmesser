import { useNavigate } from 'react-router';
import { fromLegacy, refKey, type EntityLink } from '@/core/entitylinks/types';
import { type PlannableEntry, useResolvedLinks } from '@/core/modules/contributions';
import type { ResolvedState } from '@/core/modules/types';
import { webAddress } from '@/core/net/webAddress';
import { getPlatform } from '@/core/platform';
import { t } from '@/strings';
import { Icon, type IconName, PanelLine, PanelLines, type RowMenuItem } from '@/ui';
import styles from '../routes/planner.module.css';
import { tPlanner } from '@/strings.planner';

/**
 * A row's links and its main action (planner hub K1b, CONCEPT-DESIGN §4, CONCEPT-LINKS §1.4, L7). Display only:
 * nothing here writes – a chip leads to the linked thing, the action to the source's own step (a route), and an
 * external address opens only on a tap. Labels are rendered as text nodes only.
 */

export type RowLink = Omit<EntityLink, 'from'>;

/** At most this many chips stand in the row's one chip line; every link is in ⋯ under „Verknüpft“. */
export const CHIP_MAX = 2;

/** An in-app route (`/invoices?…`); anything else – an external or protocol-relative address – is never followed. */
export const isAppRoute = (to: string): boolean => to.startsWith('/') && !to.startsWith('//');

/**
 * The links of a thing: `links`, else the deprecated `link` read as `links[0]`. One per target; a reminder first
 * (it is why the row is urgent), the rest in the source's order.
 */
export function linksOfEntry(entry: Pick<PlannableEntry, 'links' | 'link'> | undefined): RowLink[] {
  if (!entry) return [];
  const all = entry.links ?? (entry.link ? [fromLegacy(entry.link)] : []);
  const seen = new Set<string>();
  const out: RowLink[] = [];
  for (const l of all) {
    const key = refKey(l.to);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(l);
  }
  const rank = (l: RowLink) => (l.rel === 'dunning' ? 0 : 1);
  return out
    .map((l, i) => ({ l, i }))
    .sort((a, b) => rank(a.l) - rank(b.l) || a.i - b.i)
    .map((x) => x.l);
}

/** The chip's word: what the link is, from the row's side („Zur Mahnung“, „Aus Mail“, „Zur Rechnung“ …). */
export function linkWord(link: RowLink): string {
  const w = tPlanner.links;
  if (link.rel === 'dunning') return w.dunning;
  switch (link.to.module) {
    case 'invoices':
      return w.invoice;
    case 'mail':
      return link.rel === 'origin' ? w.fromMail : t.planner.row.openMail;
    case 'notes':
      return t.planner.row.openNote;
    case 'calendar':
      return w.event;
    case 'todos':
      return w.todo;
    default:
      return w.other;
  }
}

const LINK_ICONS: Record<string, IconName> = {
  mail: 'mail',
  invoices: 'receipt',
  notes: 'note',
  calendar: 'calendar',
  todos: 'checklist',
};
const linkIcon = (link: RowLink): IconName => LINK_ICONS[link.to.module] ?? 'arrowRight';

/** The glyph of a row's main action, by the module its route leads into. */
const ACTION_ICONS: Record<string, IconName> = {
  invoices: 'wallet',
  lists: 'cart',
  subscriptions: 'circleMinus',
  vault: 'file',
  people: 'users',
};
export function actionIcon(to: string): IconName {
  const module = /^\/([a-z-]+)/.exec(to)?.[1] ?? '';
  return ACTION_ICONS[module] ?? 'arrowRight';
}

/** The label of the time, or the target's title of today when it is alive here. */
const labelOf = (link: RowLink, state: ResolvedState | undefined): string =>
  state?.state === 'alive' && state.title ? state.title : link.label;

/** What a link is on this device, in a form the chip and the menu share. */
interface LinkView {
  key: string;
  word: string;
  icon: IconName;
  /** The full accessible name (word, label, and the state where it is not plain „open“). */
  name: string;
  /** Loading: shown, not yet usable. */
  loading: boolean;
  /** Said, not offered: gone, or cannot be told here without a way out. */
  note?: string;
  /** In-app route of an alive target. */
  to?: string;
  /** External address (a mail thread outside this device's cache): opens only on a tap. */
  url?: string;
}

function viewOf(link: RowLink, state: ResolvedState | undefined): LinkView {
  const w = tPlanner.links;
  const word = linkWord(link);
  const label = labelOf(link, state);
  const base = { key: refKey(link.to), word, icon: linkIcon(link) };
  if (state === undefined) return { ...base, name: w.name(word, label), loading: true };
  if (state.state === 'alive')
    return isAppRoute(state.to)
      ? { ...base, name: w.name(word, label), loading: false, to: state.to }
      : { ...base, name: w.stateName(word, label, w.gone), loading: false, note: w.gone };
  if (state.state === 'gone')
    return { ...base, name: w.stateName(word, label, w.gone), loading: false, note: w.gone };
  // An address leaves the app only through the one gate: one it rejects is said, never a dead button.
  const url = webAddress(state.url)?.url;
  return url
    ? { ...base, name: w.stateName(word, label, w.browser), loading: false, url }
    : { ...base, name: w.stateName(word, label, w.elsewhere), loading: false, note: w.elsewhere };
}

/**
 * A shared web address (package 1, COPY S7): one chip „Im Browser öffnen · host“, checked again here (scheme, length,
 * host) – opened only on a tap, never fetched.
 */
const SHARED_KEY = 'shared-url';
function sharedView(url: string | undefined): LinkView | undefined {
  const a = webAddress(url);
  if (!a) return undefined;
  const name = tPlanner.share.chip(a.host);
  return { key: SHARED_KEY, word: name, icon: 'external', name, loading: false, url: a.url };
}

/** The links of a row and their live states (`undefined` while loading); a shared address last. */
export function useRowLinks(entry: Pick<PlannableEntry, 'links' | 'link' | 'url'> | undefined) {
  const links = linksOfEntry(entry);
  const states = useResolvedLinks(links.map((l) => l.to));
  const shared = sharedView(entry?.url);
  return [...links.map((l) => viewOf(l, states?.get(refKey(l.to)))), ...(shared ? [shared] : [])];
}

export type RowLinkViews = ReturnType<typeof useRowLinks>;

function useOpen() {
  const navigate = useNavigate();
  return (v: LinkView) => {
    if (v.to) void navigate(v.to);
    else {
      // Every address leaving the app passes the one gate once more when it is opened.
      const a = webAddress(v.url);
      if (a) void getPlatform().app.openUrl(a.url);
    }
  };
}

/**
 * The row's one chip line: the first `CHIP_MAX` links, never wrapping (a long word ends in „…“, the full name is
 * the chip's accessible name and tooltip). The rest stand in ⋯ under „Verknüpft“.
 */
export function LinkChips({ views }: { views: RowLinkViews }) {
  const open = useOpen();
  if (views.length === 0) return null;
  return (
    <div role="group" className={styles.chipLine} aria-label={tPlanner.links.group}>
      {views.slice(0, CHIP_MAX).map((v) => (
        <span key={v.key} className={styles.chipItem}>
          {v.note ? (
            <span className={`${styles.linkChip} ${styles.linkChipMuted}`} title={v.name}>
              <Icon name={v.icon} size={16} />
              <span className={styles.chipText}>
                {v.word}
                <span className={styles.chipNote}>{` · ${v.note}`}</span>
              </span>
            </span>
          ) : (
            <button
              type="button"
              className={styles.linkChip}
              aria-label={v.name}
              title={v.name}
              disabled={v.loading}
              data-link-chip
              onClick={() => open(v)}
            >
              {/* One glyph per chip: the way out (the browser) says more than the kind where it applies. */}
              <Icon name={v.url ? 'external' : v.icon} size={16} />
              <span className={styles.chipText}>{v.word}</span>
            </button>
          )}
        </span>
      ))}
    </div>
  );
}

/**
 * The default panel's links (planner hub 2, package 4a): one `PanelLine` each with its chip word and label, shown only
 * – the way to a link stays its chip and ⋯ (a panel's actions live in its foot).
 */
export function PanelLinks({ views }: { views: RowLinkViews }) {
  return (
    <PanelLines label={tPlanner.links.group}>
      {views.map((v) => (
        <PanelLine key={v.key}>{v.name}</PanelLine>
      ))}
    </PanelLines>
  );
}

/** Every link as a ⋯ entry, under the heading „Verknüpft“ („Verknüpft · 3“ once one line cannot hold them). */
export function useLinkMenu(views: RowLinkViews): RowMenuItem[] {
  const open = useOpen();
  const group =
    views.length > CHIP_MAX ? tPlanner.links.groupCount(views.length) : tPlanner.links.group;
  return views.map((v, i) => ({
    id: `link-${v.key}`,
    label: v.name,
    ...(i === 0 ? { group } : {}),
    ...(v.note || v.loading ? { disabled: true } : {}),
    onSelect: () => open(v),
  }));
}

/**
 * The lead slot's main action (L7): an outlined glyph, 44 px, that leads to the source's own step – „Bezahlt …“
 * opens the invoice's pay step, „Zur Liste“ the list. A route only: the planner writes nothing. The word is the
 * accessible name (with the thing's title) and the tooltip; it is also the first ⋯ entry (CONCEPT-A11Y 10).
 */
export function ActionLead({
  action,
  title,
}: {
  action: { label: string; to: string };
  title: string;
}) {
  const navigate = useNavigate();
  return (
    <span className={styles.lead}>
      <button
        type="button"
        className={styles.actionLead}
        aria-label={tPlanner.links.actionName(action.label, title)}
        title={action.label}
        data-row-action
        onClick={() => {
          if (isAppRoute(action.to)) void navigate(action.to);
        }}
      >
        <span className={styles.actionGlyph} aria-hidden="true">
          <Icon name={actionIcon(action.to)} size={16} />
        </span>
      </button>
    </span>
  );
}

/** The action's word as the first ⋯ entry (same route as the lead). */
export function useActionMenu(action: { label: string; to: string } | undefined): RowMenuItem[] {
  const navigate = useNavigate();
  if (!action || !isAppRoute(action.to)) return [];
  return [{ id: 'action', label: action.label, onSelect: () => void navigate(action.to) }];
}

/**
 * The row's ⋯ in its order (QA 7 P14): the action's word and the day's steps („Los“, „Verschieben …“, „Später“,
 * „Dauer …“, „Aufteilen …“) on the first level; everything from the group „Mehr“ on (the first entry that carries a
 * heading) and the links under „Verknüpft“ behind „Mehr …“, a second level. The flat list stays the callers' (their
 * filters by id); only what the ⋯ shows is nested.
 */
export function withLinks(
  menu: RowMenuItem[],
  action: RowMenuItem[],
  links: RowMenuItem[],
): RowMenuItem[] {
  const at = menu.findIndex((item) => item.group !== undefined);
  const split = at < 0 ? menu.length : at;
  // The second level needs no heading „Mehr“: „Mehr …“ leads into it.
  const rest = menu.slice(split).map((item, i) => {
    if (i > 0) return item;
    const { group: _heading, ...plain } = item;
    return plain;
  });
  const more = [...rest, ...links];
  return [
    ...action,
    ...menu.slice(0, split),
    ...(more.length
      ? [{ id: 'more', label: t.planner.row.moreMenu, onSelect: () => undefined, items: more }]
      : []),
  ];
}
