import { useLiveQuery } from 'dexie-react-hooks';
import { useBackToPlan } from '@/core/entitylinks/returnTo';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { listMailAccounts } from '@/core/mail/accounts';
import { mailLabels } from '@/core/mail/service';
import type { MailAccountRef, MailLabel } from '@/core/mail/types';
import { useSettings } from '@/core/settings/settings';
import { settingsPath } from '@/core/settings/registry/paths';
import { useUiStore } from '@/stores/ui';
import { PlanMarkLink, usePlanMarks } from '@/core/entitylinks/PlanMark';
import { StartDataMenu } from '@/core/importer/StartDataMenu';
import { t } from '@/strings';
import { useModuleStates } from '@/core/modules/activation';
import {
  Button,
  Chip,
  Chips,
  GroupedList,
  Icon,
  IconButton,
  ItemList,
  ItemRow,
  EmptyState,
  LeadPlate,
  MetaChips,
  PageAction,
  PageHeader,
  SelectField,
  Skeleton,
  TextField,
  useMediaQuery,
  useSelection,
  type GroupedListGroup,
  type IconName,
  type RowMenuItem,
} from '@/ui';
import { analyzeMessage } from '@/core/mail/heuristics';
import type { MailFinding } from '@/core/connectors/types';
import { MODULE_HUES, type ModuleHue } from '@/core/modules/types';
import { SignatureMark } from '@/ui/identity';
import { DEMO_ACCOUNT, DEMO_EMAIL, type CachedThreadView } from '../cache';
import { MailError } from '../components/MailError';
import { MailSettingsPanel } from '../components/MailSettingsPanel';
import { ComposeDialog } from '../components/ComposeDialog';
import { PendingSendBar } from '../components/PendingSendBar';
import { EventLine, InvoiceLine } from '../components/InvoiceLine';
import { ThreadView } from '../components/ThreadView';
import { BatchBar } from '../components/BatchBar';
import { createInvoice, noteReminder, type InvoiceOffer } from '../invoiceRow';
import { useInvoiceOffers } from '../useInvoiceOffers';
import { emptyCompose, type ComposeState } from '../composeState';
import { hasFeature } from '@/core/mail/service';
import { usePageWidthAtLeast } from '@/ui/pageWidth';
import { InboxHead } from '../components/InboxHead';
import { PlanAllDialog } from '../components/PlanAllDialog';
import {
  deletedThreads,
  openPlans,
  planMail,
  planMany,
  plannedThreads,
  planTitle,
  safeThreadId,
} from '../planMail';
import styles from '../components/mail.module.css';
import { dayGroup, personName, shortWhen, subjectOf, type DayGroup } from '../format';
import { threadRepo } from '../repo';
import { settings } from '../settings';
import { rowAction } from '../rowActions';
import { STEPS } from '../mailActions';
import { answeredRows, closeAnswered } from '../answered';
import {
  FILTERS,
  forgetSearch,
  hasFilter,
  isSaved,
  readSaved,
  readSearches,
  rememberSearch,
  saveSearch,
  suggestionsFor,
  toggleFilter,
} from '../searchHistory';
import { focusedThreadId, useMailKeys } from '../useMailKeys';
import { useMailbox } from '../useMailbox';
import { KIND_FILTERS, kindFilterOf, kindOf } from '../kinds';
import { markDone, markLater, readMarks, unmark, waitingThreads, type WaitingRule } from '../queue';
import { loadThreads } from '../cache';
import { now, today } from '@/core/time/now';
import { useLocalSearch } from '../useLocalSearch';
import type { HitLine } from '../searchIndex';
import { Highlight } from '../components/Highlight';
import { useMailSummary } from '../useSummary';
import { tMail } from '@/strings.mail';

const GROUPS: DayGroup[] = ['today', 'yesterday', 'week', 'older'];
const DEFAULT_LABELS: MailLabel[] = ['INBOX', 'STARRED', 'IMPORTANT', 'SENT'].map((id) => ({
  id,
  name: id,
  kind: 'system',
}));

const labelName = (l: MailLabel) => t.mail.page.labels[l.id] ?? l.name;

/** The folder rail's icons (E1): the system folders by their meaning, every own label a folder. */
const LABEL_ICONS: Record<string, IconName> = {
  INBOX: 'mail',
  STARRED: 'star',
  IMPORTANT: 'bookmark',
  SENT: 'arrowRight',
  DRAFT: 'edit',
  TRASH: 'trash',
  SPAM: 'alert',
};
const labelIcon = (l: MailLabel): IconName => LABEL_ICONS[l.id] ?? 'folder';

/** Sender plates take a module hue, never slate (the plate's own fallback): the same address always the same hue. */
const SENDER_HUES = MODULE_HUES.filter((h) => h !== 'slate');
function senderHue(email: string): ModuleHue {
  let h = 0;
  for (const c of email.trim().toLowerCase()) h = (h * 31 + c.codePointAt(0)!) >>> 0;
  return SENDER_HUES[h % SENDER_HUES.length]!;
}

/**
 * The appointment a row's own lines name (local rules, nothing leaves the device): only where no invoice was read,
 * never for a newsletter or a thread the person wrote in last, and only while its day is today or ahead.
 */
function eventOf(th: CachedThreadView): MailFinding | undefined {
  if (th.lastFromMe || th.personal === false) return undefined;
  const found = analyzeMessage({
    id: th.lastMessageId ?? th.id,
    from: th.from.name ? `${th.from.name} <${th.from.email}>` : th.from.email,
    subject: th.subject,
    snippet: th.snippet,
    dateMs: th.date,
    bulk: false,
  });
  // A day that is over is no find any more: the card would only add load to the list.
  return found?.kind === 'event' && found.date && found.date >= today() ? found : undefined;
}

/** A part of the search result: „Auf diesem Gerät“ or „Im Postfach“, with a quiet line when it has no rows. */
interface ListSection {
  id: string;
  label: string;
  detail?: string;
  threads: CachedThreadView[];
  note?: string;
  /** More hits than shown: a quiet button shows the next ones. */
  more?: { count: number; onShow: () => void };
  /** All hits of the part when only some are shown. */
  total?: number;
}

function ThreadList({
  threads,
  onOpen,
  menuFor,
  planned,
  planLabel,
  plannerOn,
  onPlan,
  titleOf,
  invoices,
  onInvoice,
  selection,
  answered,
  onAnswered,
  sections,
  terms,
  hitLines,
  events,
  currentId,
}: {
  threads: CachedThreadView[];
  /** Appointments read from the rows (`eventOf`): a card under the row. */
  events: ReadonlyMap<string, MailFinding>;
  /** The thread open beside the list (wide page): its row carries the current tone. */
  currentId?: string | null;
  /** A running search: these parts instead of the day groups (every part open). */
  sections?: ListSection[];
  /** Search words to mark in sender, subject and preview (as text, never HTML). */
  terms?: readonly string[];
  /** Where a hit was found when the row's own lines do not show it. */
  hitLines?: ReadonlyMap<string, HitLine>;
  /** Select mode: a checkbox per row (Shift-click takes a range). */
  selection?: {
    isSelected: (id: string) => boolean;
    toggle: (id: string, extend: boolean) => void;
  };
  onOpen: (id: string) => void;
  /** Quick actions of one row (in den Plan, read/unread, archive). */
  menuFor?: (th: CachedThreadView) => RowMenuItem[];
  /** Threads that have a ToDo made from them: the row says „im Plan“ instead of offering it. */
  planned: ReadonlySet<string>;
  /** „In den Plan“ (planner on) or „Als ToDo“. */
  planLabel: string;
  /** Planner on: the row mark says „im Plan“, else „als ToDo da“. */
  plannerOn: boolean;
  onPlan?: (th: CachedThreadView) => void;
  /** The ToDo title the action would write (the label names it). */
  titleOf: (th: CachedThreadView) => string;
  /** Rows read as an invoice or payment reminder: the muted line with its values and one verb. */
  invoices: ReadonlyMap<string, InvoiceOffer>;
  onInvoice: (th: CachedThreadView, offer: InvoiceOffer) => void;
  /** Planned rows whose newest message is the person's own: thread id → open ToDo id („Beantwortet?“). */
  answered: ReadonlyMap<string, string>;
  onAnswered: (todoId: string) => void;
}) {
  const hover = useMediaQuery('(hover: hover)');
  // „Im Plan · Mi“ (planner hub 2, package 10b): one read for every row shown, the day of the ToDo made from the
  // thread (its `origin` link). Without a day yet the row keeps its own „im Plan“ (as before 10b).
  const listed = sections ? sections.flatMap((sec) => sec.threads) : threads;
  const marks = usePlanMarks(
    'mail',
    plannerOn
      ? listed.map((th) => ({ id: th.id, ...(planned.has(th.id) ? { fallback: true } : {}) }))
      : [],
  );
  const dayOf = (id: string) => {
    const mark = marks?.get(id);
    return mark && mark.kind !== 'noDay' ? mark : undefined;
  };
  const rowsOf = (rows: CachedThreadView[]) => (
    <ItemList>
      {rows.map((th) => (
        <ItemRow
          key={th.id}
          current={!!currentId && th.id === currentId}
          // E1: the sender's plate (initials in the sender's hue) with the unread dot; sender and time on the title
          // line, the subject in the first ink, one snippet line, a file chip for an attachment.
          lead={
            <span className={styles.plate}>
              <LeadPlate name={personName(th.from)} hue={senderHue(th.from.email)} />
              {th.unread ? (
                <span
                  className={styles.unreadDot}
                  aria-hidden="true"
                  data-testid="mail-unread-dot"
                />
              ) : null}
            </span>
          }
          title={
            <span className={styles.rowTitle} data-thread-id={th.id}>
              <span className={th.unread ? styles.unreadRow : styles.rowFrom}>
                {th.unread ? <span className="sr-only">{tMail.finds.unread}: </span> : null}
                <Highlight text={personName(th.from)} terms={terms} />
                {th.messageCount > 1 ? (
                  <span className={styles.rowCount}> ({th.messageCount})</span>
                ) : null}
              </span>
              <span className={styles.rowWhen}>
                {th.labelIds.includes('STARRED') ? (
                  <span
                    className={styles.starMark}
                    role="img"
                    aria-label={t.mail.page.starredMark}
                    data-testid="mail-starred"
                  >
                    <Icon name="star" size={14} />{' '}
                  </span>
                ) : null}
                {/* „als ToDo da“ / „im Plan“ until the plan gives the ToDo a day: then the shared mark stands under
                    the meta line instead. */}
                {planned.has(th.id) && !(plannerOn && dayOf(th.id)) ? (
                  <span className={styles.planMark} data-testid="mail-in-plan">
                    {plannerOn ? tMail.plan.mark : tMail.plan.todo.mark} ·{' '}
                  </span>
                ) : null}
                {shortWhen(th.date)}
              </span>
            </span>
          }
          meta={
            <span className={styles.rowText}>
              <span
                className={th.unread ? `${styles.subject} ${styles.unreadRow}` : styles.subject}
              >
                <Highlight text={subjectOf(th.subject)} terms={terms} />
              </span>
              {th.snippet ? (
                <span className={styles.snippet}>
                  {' '}
                  <Highlight text={th.snippet} terms={terms} />
                </span>
              ) : null}
              {th.hasAttachment ? (
                <span className={styles.rowChips} data-testid="mail-attachment">
                  {' '}
                  <MetaChips items={[{ icon: 'file', label: tMail.finds.attachment }]} />
                </span>
              ) : null}
            </span>
          }
          below={plannerOn && dayOf(th.id) ? <PlanMarkLink state={dayOf(th.id)} /> : undefined}
          onOpen={() => onOpen(th.id)}
          selectable={!!selection}
          selected={selection?.isSelected(th.id)}
          onSelectChange={(_, extend) => selection?.toggle(th.id, extend)}
          menu={menuFor?.(th)}
          // A quiet button only where the pointer hovers (PC); on touch it is in ⋯ and a swipe,
          // so a phone row never carries a standing button.
          actions={
            hover && onPlan && !planned.has(th.id) ? (
              <Button
                size="sm"
                variant="ghost"
                aria-label={tMail.plan.actionFor(planLabel, titleOf(th))}
                onClick={() => onPlan(th)}
                data-testid="mail-plan-row"
              >
                {planLabel}
              </Button>
            ) : undefined
          }
          onSwipeLeft={onPlan && !planned.has(th.id) ? () => onPlan(th) : undefined}
          swipeLeftLabel={planLabel}
        >
          {hitLines?.get(th.id) ? (
            <p className={styles.hitLine} data-testid="mail-hit-line">
              {hitLines.get(th.id)!.kind === 'file' ? tMail.find.inFile : tMail.find.inText}
              {': '}
              <Highlight text={hitLines.get(th.id)!.text} terms={terms} />
            </p>
          ) : null}
          {invoices.get(th.id) ? (
            <InvoiceLine
              offer={invoices.get(th.id)!}
              onAct={() => onInvoice(th, invoices.get(th.id)!)}
            />
          ) : events.get(th.id) ? (
            <EventLine finding={events.get(th.id)!} />
          ) : null}
          {answered.get(th.id) ? (
            <AnsweredLine title={titleOf(th)} onDone={() => onAnswered(answered.get(th.id)!)} />
          ) : null}
        </ItemRow>
      ))}
    </ItemList>
  );
  if (sections)
    return (
      <div className={styles.list}>
        <GroupedList
          listId="mail-search"
          forceOpen
          groups={sections.map((sec) => ({
            id: sec.id,
            label: sec.label,
            count: sec.total ?? sec.threads.length,
            countHidden: (sec.total ?? sec.threads.length) === 0,
            detail: sec.detail,
            children: (
              <>
                {/* A status line that stays mounted (a live region must exist before its text changes): a screen
                  reader hears „nothing more“ or „not reachable“ when the part settles. */}
                <p className={sec.note ? styles.sectionNote : 'sr-only'} role="status">
                  {sec.note ?? ''}
                </p>
                {sec.threads.length > 0 ? rowsOf(sec.threads) : null}
                {sec.more ? (
                  <div className={styles.row}>
                    <Button variant="ghost" onClick={sec.more.onShow}>
                      {tMail.find.onDeviceMore(sec.more.count)}
                    </Button>
                  </div>
                ) : null}
              </>
            ),
          }))}
        />
      </div>
    );
  const groups: GroupedListGroup[] = GROUPS.map((g) => {
    const rows = threads.filter((th) => dayGroup(th.date) === g);
    return { id: g, label: t.mail.page.groups[g], count: rows.length, children: rowsOf(rows) };
  }).filter((g) => g.count > 0);
  return (
    <div className={styles.list}>
      <GroupedList listId="mail" groups={groups} />
    </div>
  );
}

const NO_OFFERS: ReadonlyMap<string, InvoiceOffer> = new Map();
const NO_ANSWERED: ReadonlyMap<string, string> = new Map();
const NO_PLANS: ReadonlyMap<string, string> = new Map();
const NO_EVENTS: ReadonlyMap<string, MailFinding> = new Map();

/** „Beantwortet? · Erledigt“: a question, never a claim; the one verb ticks the ToDo off (with undo). */
function AnsweredLine({ title, onDone }: { title: string; onDone: () => void }) {
  return (
    <p className={styles.invoiceLine} data-testid="mail-answered">
      <span className={styles.invoiceText}>{tMail.answered.question}</span>
      <Button size="sm" variant="ghost" aria-label={tMail.answered.doneFor(title)} onClick={onDone}>
        {tMail.answered.done}
      </Button>
    </p>
  );
}

/** Page width (rem) from which folders, list and reading pane stand side by side: 13 + 20 + 24 rem and two gaps. */
const MAIL_COLUMNS_REM = 59;
/** Hits of the device part shown at once, and added per „weitere zeigen“. */
const DEVICE_PAGE = 50;

export default function MailPage() {
  const [params, setParams] = useSearchParams();
  // L6: opened from the plan, the back control returns to that day's room (once).
  const { back: backToPlan, toPlan } = useBackToPlan();
  const [prefs] = useSettings('module.mail', settings.schema, settings.defaults);
  const live = useLiveQuery(() => listMailAccounts(), []);
  const demoCount = useLiveQuery(
    () =>
      threadRepo.table
        .where('accountKey')
        .equals(DEMO_ACCOUNT)
        .filter((r) => r.deletedAt === null)
        .count(),
    [],
  );
  const accounts: MailAccountRef[] = useMemo(() => {
    if (!live) return [];
    if (live.length > 0) return live;
    return demoCount ? [{ key: DEMO_ACCOUNT, connectorId: 'demo', email: DEMO_EMAIL }] : [];
  }, [live, demoCount]);

  const account = accounts.find((a) => a.key === params.get('account')) ?? accounts[0];
  const labelId = params.get('label') ?? 'INBOX';
  const query = params.get('q') ?? '';
  const threadId = params.get('thread');
  const personalOnly = params.get('personal') === '1';
  const kind = kindFilterOf(params.get('kind'));
  // „Wartet auf mich“: the folder entry, or `?view=waiting` (the planner's jump). The address word is read once
  // and removed (it is untrusted input; only this one value means anything), nothing is written.
  const [queueOpen, setQueueOpen] = useState(false);
  const viewParam = params.get('view');
  if (viewParam === 'waiting' && !queueOpen) setQueueOpen(true);
  useEffect(() => {
    if (viewParam === null) return;
    const p = new URLSearchParams(params);
    p.delete('view');
    if (viewParam === 'waiting') p.delete('q');
    setParams(p, { replace: true });
  }, [viewParam, params, setParams]);
  const states = useModuleStates();
  const planLabel = states?.planner ? tMail.plan.action : tMail.plan.asTodo;
  const canPlan = !!states?.todos;
  const planned =
    useLiveQuery(
      () => (account ? plannedThreads(account.key) : Promise.resolve(new Set<string>())),
      [account?.key],
    ) ?? new Set<string>();
  const [planAll, setPlanAll] = useState(false);
  // Read when the preview opens: which listed mails had a ToDo that was deleted since.
  const [deleted, setDeleted] = useState<Set<string>>(new Set());
  const [draft, setDraft] = useState(query);
  const [seenQuery, setSeenQuery] = useState(query);
  if (seenQuery !== query) {
    // the address changed (search ended, link followed): the field follows
    setSeenQuery(query);
    setDraft(query);
  }
  const [panel, setPanel] = useState(false);
  const [compose, setCompose] = useState<
    { state: ComposeState; title: string; account: MailAccountRef } | undefined
  >();
  const [fetched, setFetched] = useState<{ key: string; labels: MailLabel[] } | undefined>();
  const labels =
    account && fetched?.key === account.key && account.key !== DEMO_ACCOUNT
      ? fetched.labels
      : DEFAULT_LABELS;

  const box = useMailbox(account, labelId, query);
  const summary = useMailSummary();
  // The standard folders carry no counts of their own (demo, a failed label fetch): the inbox then shows the unread
  // count the head shows – only with one account, where both mean the same mailbox.
  const unreadOf = (l: MailLabel): number | undefined =>
    l.unread ??
    (l.id === 'INBOX' && accounts.length === 1 && summary && summary.total > 0
      ? summary.unread
      : undefined);
  // A running search: the hits on this device first (instant, also offline), the mailbox's answer below without them.
  const searching = query.trim() !== '';
  const inQueue = queueOpen && !searching;
  const waitingRule = (prefs as { waitingRule?: WaitingRule } | undefined)?.waitingRule ?? 'reply';
  // The queue reads the cached headers (all folders of this device, newest 200) and the device-local marks.
  const cachedHeaders = useLiveQuery(
    () => (account ? loadThreads(account.key, { limit: 200 }) : Promise.resolve([])),
    [account?.key],
  );
  const [marks, setMarks] = useState(readMarks);
  const waiting = useMemo(
    () =>
      account && cachedHeaders
        ? waitingThreads(cachedHeaders, {
            rule: waitingRule,
            marks,
            accountKey: account.key,
            me: account.email,
            at: now(),
          })
        : [],
    [account, cachedHeaders, waitingRule, marks],
  );
  const local = useLocalSearch(account?.key, query, box.tick);
  const localIds = useMemo(() => new Set(local?.hits.map((h) => h.thread.id)), [local]);
  const listed = useMemo(() => {
    if (inQueue) return waiting;
    if (!searching) return box.threads;
    // A thread both parts know shows the mailbox's fresh copy (labels, unread) in the device part.
    const fresh = new Map(box.threads.map((th) => [th.id, th]));
    return [
      ...(local?.hits.map((h) => {
        const f = fresh.get(h.thread.id);
        // The index knows attachments from opened mails that Gmail's list does not report.
        return f ? { ...f, hasAttachment: f.hasAttachment || h.thread.hasAttachment } : h.thread;
      }) ?? []),
      ...box.threads.filter((th) => !localIds.has(th.id)),
    ];
  }, [inQueue, waiting, searching, local, localIds, box.threads]);
  // The device part shows 50 hits at first (a broad word can match hundreds); „N weitere zeigen“ adds more.
  const limitKey = `${account?.key}|${query}`;
  const [deviceLimit, setDeviceLimit] = useState({ q: limitKey, n: DEVICE_PAGE });
  if (deviceLimit.q !== limitKey) setDeviceLimit({ q: limitKey, n: DEVICE_PAGE });
  const hitLines = useMemo(() => {
    const m = new Map<string, HitLine>();
    for (const h of local?.hits ?? []) if (h.line) m.set(h.thread.id, h.line);
    return m;
  }, [local]);
  // Three columns follow the room the page really has (sidebar, rail and window all count); outside a page container the window decides.
  const pageWide = usePageWidthAtLeast(MAIL_COLUMNS_REM);
  const windowWide = useMediaQuery('(min-width: 1200px)');
  const wide = pageWide ?? windowWide;
  const [recent, setRecent] = useState<string[]>(readSearches);
  const [saved, setSaved] = useState<string[]>(readSaved);
  const searchForm = useRef<HTMLFormElement>(null);
  // The remembered entry that matches the running search (any case), in its stored spelling.
  const savedQuery = query
    ? saved.find((x) => x.toLowerCase() === query.trim().toLowerCase())
    : undefined;
  const senders = useMemo(() => [...new Set(listed.map((th) => personName(th.from)))], [listed]);
  const suggestions = suggestionsFor(draft, recent, senders);
  const images = (prefs as { images?: string } | undefined)?.images === 'always';
  const cacheBodies = (prefs as { cacheBodies?: boolean } | undefined)?.cacheBodies ?? true;
  const confirmMoves = (prefs as { confirmMoves?: boolean } | undefined)?.confirmMoves ?? true;
  const localAi = (prefs as { localAi?: boolean } | undefined)?.localAi ?? false;
  const offerPersonal = (prefs as { offerPersonal?: boolean } | undefined)?.offerPersonal ?? true;
  const offerPlanAll = (prefs as { offerPlanAll?: boolean } | undefined)?.offerPlanAll ?? true;
  const shown = useMemo(() => {
    // „Persönlich“ shapes the inbox, not a search: a search looks at every mail (an invoice is not from a person).
    // Headers cached before the flag existed (`personal` unknown) stay in until the next fetch.
    if (searching) {
      const here = listed.filter((th) => localIds.has(th.id)).slice(0, deviceLimit.n);
      return [...here, ...listed.filter((th) => !localIds.has(th.id))];
    }
    if (inQueue || !offerPersonal) return listed;
    if (kind) return listed.filter((th) => kindOf(th) === kind);
    return personalOnly ? listed.filter((th) => th.personal !== false) : listed;
  }, [inQueue, searching, listed, localIds, deviceLimit.n, personalOnly, kind, offerPersonal]);
  const offerInvoices = (prefs as { offerInvoices?: boolean } | undefined)?.offerInvoices ?? true;
  const invoices = useInvoiceOffers(shown, offerInvoices) ?? NO_OFFERS;
  // Appointments are read like invoices, from the row's own lines and on this device only; a row that holds an
  // invoice keeps that card.
  const events = useMemo(() => {
    if (!offerInvoices) return NO_EVENTS;
    const out = new Map<string, MailFinding>();
    for (const th of shown) {
      const found = eventOf(th);
      if (found) out.set(th.id, found);
    }
    return out;
  }, [shown, offerInvoices]);
  // Select mode (manage permission): checkboxes on the rows and the batch bar. A new folder, search or
  // account starts without a selection.
  const [selecting, setSelecting] = useState(false);
  // The row that holds the select switch (`Button` takes no ref): focus goes back to the switch after a batch.
  const selectRow = useRef<HTMLDivElement>(null);
  // Bumped when a batch changed the thread open beside the list: it loads again with its new labels.
  const [viewTick, setViewTick] = useState(0);
  const order = useMemo(() => shown.map((th) => th.id), [shown]);
  const selection = useSelection(order);
  // Only what is on screen counts (a reload can drop a selected thread).
  const selected = shown.filter((th) => selection.isSelected(th.id));
  // A batch emptied the list: select mode ends with it (its switch is gone).
  if (selecting && shown.length === 0 && !box.loading) setSelecting(false);
  const viewKey = `${account?.key}|${labelId}|${query}|${personalOnly}|${kind}|${inQueue}`;
  const [seenView, setSeenView] = useState(viewKey);
  if (seenView !== viewKey) {
    setSeenView(viewKey);
    setSelecting(false);
    if (selection.count > 0) selection.clear();
  }
  const showAnswered = (prefs as { showAnswered?: boolean } | undefined)?.showAnswered ?? true;
  const openTodos =
    useLiveQuery(
      () =>
        // Only while ToDos are on: nobody else can tick the ToDo off.
        account && showAnswered && canPlan ? openPlans(account.key) : Promise.resolve(NO_PLANS),
      [account?.key, showAnswered, canPlan],
    ) ?? NO_PLANS;
  const answered = useMemo(
    () => answeredRows(shown, openTodos, showAnswered),
    [shown, openTodos, showAnswered],
  );
  // An unsure invoice row asked for the sheet: the thread opens with it (never a write without a look).
  const [startInvoice, setStartInvoice] = useState<string | undefined>();
  // The filter hides every mail loaded so far: say so and offer the way back, never a bare „empty“.
  const filteredOut =
    !inQueue && (personalOnly || !!kind) && offerPersonal && box.threads.length > 0;
  // Walking through the queue one mail at a time (the step bar above the open mail).
  const [walking, setWalking] = useState(false);
  if (walking && !inQueue) setWalking(false);

  // `?open=<threadId>` (a link back from a ToDo or the planner) is untrusted: a plain id, and only a
  // thread this account has in its cache, is opened; anything else is dropped without a request.
  const openParam = params.get('open');
  const openAccountKey = account?.key;
  // The setter changes with every parameter change; the lookup must not restart for that.
  const setParamsRef = useRef(setParams);
  useEffect(() => {
    setParamsRef.current = setParams;
  });
  useEffect(() => {
    if (openParam === null || !openAccountKey) return;
    const id = safeThreadId(openParam);
    // A newer link or account wins: the answer of an older lookup is dropped (no second toast, no
    // overwrite of parameters set in the meantime).
    let alive = true;
    void (async () => {
      const known = id ? await threadRepo.get(`${openAccountKey}|${id}`) : undefined;
      if (!alive) return;
      // Not on this device (another device's entry, an old cache): say so instead of a silent inbox.
      // A malformed value is dropped without a word: it names no mail.
      if (!known && id) useUiStore.getState().toast(tMail.plan.notHere);
      setParamsRef.current(
        (prev) => {
          const p = new URLSearchParams(prev);
          if (p.get('open') !== openParam) return p;
          p.delete('open');
          if (known) p.set('thread', id!);
          return p;
        },
        { replace: true },
      );
    })();
    return () => {
      alive = false;
    };
  }, [openParam, openAccountKey]);

  useEffect(() => {
    if (!account || account.key === DEMO_ACCOUNT) return;
    let alive = true;
    void mailLabels(account)
      .then((l) => alive && setFetched({ key: account.key, labels: l }))
      .catch(() => undefined); // the standard folders stay
    return () => {
      alive = false;
    };
  }, [account]);

  function update(next: Record<string, string | null>) {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) {
      if (v === null || v === '') p.delete(k);
      else p.set(k, v);
    }
    setParams(p);
  }

  const canWrite =
    !!account && (hasFeature(account, 'mail-send') || hasFeature(account, 'mail-modify'));
  const shortcuts = (prefs as { shortcuts?: boolean } | undefined)?.shortcuts ?? true;
  // Page-level keys; the open thread adds its own (archive, star, reply …) in `ThreadView`.
  useMailKeys(shortcuts && !!account, {
    compose: () => {
      if (canWrite && account)
        setCompose({ state: emptyCompose(), title: tMail.write.compose.titleNew, account });
    },
    search: () => searchForm.current?.querySelector<HTMLInputElement>('input')?.focus(),
    back: () => {
      if (!threadId) return;
      setStartInvoice(undefined);
      update({ thread: null });
    },
    open: () => {
      const id = focusedThreadId();
      if (id) update({ thread: id });
    },
    select: () => {
      const id = focusedThreadId();
      if (!id || !account || !hasFeature(account, 'mail-modify')) return;
      setSelecting(true);
      selection.toggle(id, false);
    },
  });
  const header = (
    <>
      <InboxHead unread={summary && summary.total > 0 ? summary.unread : undefined} />
      <PageHeader title={t.mail.meta.name}>
        {canWrite && account ? (
          <PageAction
            short={tMail.write.short}
            plusName={tMail.write.newMail}
            onClick={() =>
              setCompose({ state: emptyCompose(), title: tMail.write.compose.titleNew, account })
            }
          >
            <Icon name="plus" size={18} />
            {tMail.write.newMail}
          </PageAction>
        ) : null}
        {/* In the head's ⋯ (QA 7 HD3), so the panel (it alone clears the mail cache) opens in every state of the page:
            no account, loading, an open mail in a narrow window. Named in words: the gear beside it is the module's. */}
        <StartDataMenu
          moduleId="mail"
          items={[{ id: 'settings', label: t.mail.page.settings, onSelect: () => setPanel(true) }]}
        />
      </PageHeader>
    </>
  );

  if (live && accounts.length === 0)
    return (
      <>
        {header}
        <EmptyState
          title={tMail.connect.title}
          testId="mail-empty"
          motif={<SignatureMark id="stamp" size={64} />}
        >
          <p>{tMail.connect.body}</p>
          <Link to={settingsPath('verbindungen', 'connectors')}>{tMail.connect.action}</Link>
        </EmptyState>
        <MailSettingsPanel open={panel} onClose={() => setPanel(false)} />
      </>
    );
  if (!account)
    return (
      <>
        {header}
        <Skeleton height="8rem" />
        <MailSettingsPanel open={panel} onClose={() => setPanel(false)} />
      </>
    );

  const writeUi = (
    <>
      <PendingSendBar
        onReopen={(state, acc) =>
          setCompose({ state, title: tMail.write.compose.titleNew, account: acc })
        }
      />
      {compose ? (
        <ComposeDialog
          account={compose.account}
          initial={compose.state}
          title={compose.title}
          onClose={() => setCompose(undefined)}
        />
      ) : null}
    </>
  );

  const threadView = threadId ? (
    <ThreadView
      key={`${account.key}|${threadId}|${startInvoice === threadId ? 'invoice' : ''}|${viewTick}`}
      account={account}
      threadId={threadId}
      cacheBodies={cacheBodies}
      autoLoadImages={images}
      labels={labels}
      confirmMoves={confirmMoves}
      localAi={localAi}
      shortcuts={shortcuts}
      onChanged={box.reload}
      // A forward that finished loading never replaces a compose window the user opened meanwhile.
      onCompose={(state, title) => setCompose((cur) => cur ?? { state, title, account })}
      {...(toPlan ? { backLabel: t.actions.backToPlan } : {})}
      onBack={() => {
        setStartInvoice(undefined);
        update({ thread: null });
        backToPlan();
      }}
      startInvoice={startInvoice === threadId}
    />
  ) : null;

  const walkIndex = walking && threadId ? waiting.findIndex((th) => th.id === threadId) : -1;
  /** The next mail of the walk after the open one (the list is read before a mark changes it). */
  const walkOn = (from: number, marked: boolean) => {
    const next = waiting[from + 1];
    if (next) return update({ thread: next.id });
    setWalking(false);
    update({ thread: null });
    // After a mark its undo notice stays (one notice at a time); the end of the walk speaks for itself then.
    if (!marked) useUiStore.getState().toast(tMail.queue.walkEnd);
  };
  const doneWith = (th: CachedThreadView, how: 'done' | 'later') => {
    setMarks(how === 'done' ? markDone(account.key, th.id) : markLater(account.key, th.id));
    useUiStore.getState().toast(how === 'done' ? tMail.queue.doneToast : tMail.queue.laterToast, {
      label: t.ui.undo,
      run: () => setMarks(unmark(account.key, th.id)),
    });
  };
  const stepBar =
    walkIndex >= 0 ? (
      <div className={styles.stepBar} role="group" aria-label={tMail.queue.stepBar}>
        <span className={styles.stepText}>{tMail.queue.step(walkIndex + 1, waiting.length)}</span>
        <Button
          size="sm"
          aria-label={tMail.queue.doneFor(planTitle(account, waiting[walkIndex]!))}
          onClick={() => {
            const th = waiting[walkIndex]!;
            doneWith(th, 'done');
            walkOn(walkIndex, true);
          }}
        >
          {tMail.queue.done}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          aria-label={tMail.queue.laterFor(planTitle(account, waiting[walkIndex]!))}
          onClick={() => {
            const th = waiting[walkIndex]!;
            doneWith(th, 'later');
            walkOn(walkIndex, true);
          }}
        >
          {tMail.queue.later}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => walkOn(walkIndex, false)}>
          {tMail.queue.next}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setWalking(false);
            update({ thread: null });
          }}
        >
          {tMail.queue.leave}
        </Button>
      </div>
    ) : null;

  // Phone and narrow windows: the mail replaces the list. From 59 rem of page both stay (see below).
  if (threadId && !wide)
    return (
      <>
        {header}
        {writeUi}
        {stepBar}
        {threadView}
        <MailSettingsPanel open={panel} onClose={() => setPanel(false)} />
      </>
    );

  const canModify = hasFeature(account, 'mail-modify');
  const onPlan = canPlan
    ? (th: CachedThreadView) => void planMail(account, th, box.reload)
    : undefined;
  const menuFor =
    onPlan || canModify || inQueue
      ? (th: (typeof box.threads)[number]): RowMenuItem[] => [
          ...(inQueue
            ? [
                { id: 'done', label: tMail.queue.done, onSelect: () => doneWith(th, 'done') },
                { id: 'later', label: tMail.queue.later, onSelect: () => doneWith(th, 'later') },
              ]
            : []),
          ...(onPlan && !planned.has(th.id)
            ? [{ id: 'plan', label: planLabel, onSelect: () => onPlan(th) }]
            : []),
          ...(canModify ? modifyItems(th) : []),
        ]
      : undefined;
  const starItem = (th: (typeof box.threads)[number]): RowMenuItem =>
    th.labelIds.includes('STARRED')
      ? {
          id: 'unstar',
          label: t.mail.page.rowUnstar,
          onSelect: () => void rowAction(account, th, 'unstar', box.reload),
        }
      : {
          id: 'star',
          label: t.mail.page.rowStar,
          onSelect: () => void rowAction(account, th, 'star', box.reload),
        };
  const modifyItems = (th: (typeof box.threads)[number]): RowMenuItem[] => [
    th.unread
      ? {
          id: 'read',
          label: t.mail.page.rowRead,
          onSelect: () => void rowAction(account, th, 'read', box.reload),
        }
      : {
          id: 'unread',
          label: t.mail.page.rowUnread,
          onSelect: () => void rowAction(account, th, 'unread', box.reload),
        },
    starItem(th),
    ...(th.labelIds.includes('INBOX')
      ? [
          {
            id: 'archive',
            label: t.mail.page.rowArchive,
            onSelect: () => void rowAction(account, th, 'archive', box.reload),
          },
        ]
      : []),
  ];

  const openRow = (id: string) => {
    // In select mode a tap on a row ticks it (a mis-tap never leaves the list).
    if (selecting) return selection.toggle(id, false);
    setStartInvoice(undefined);
    update({ thread: id });
  };
  const onInvoice = (th: CachedThreadView, offer: InvoiceOffer) => {
    if (offer.kind === 'create') void createInvoice(account, th, offer, box.reload);
    else if (offer.kind === 'note') void noteReminder(account, th, offer, box.reload);
    else if (offer.kind === 'check') {
      setStartInvoice(th.id);
      update({ thread: th.id });
    }
  };
  const demo = account.key === DEMO_ACCOUNT;
  /** The two parts of a search; each says in words when it has nothing (never a bare empty list). */
  const searchSections = (): ListSection[] => {
    const here = shown.filter((th) => localIds.has(th.id));
    const there = shown.filter((th) => !localIds.has(th.id));
    const device: ListSection = {
      id: 'device',
      label: tMail.find.onDevice,
      detail:
        local && local.unsupported.length === 0
          ? tMail.find.onDeviceDetail(local.searched)
          : undefined,
      threads: here,
      total: local ? Math.max(here.length, local.hits.length) : undefined,
      more:
        local && local.hits.length > here.length
          ? {
              count: Math.min(DEVICE_PAGE, local.hits.length - here.length),
              onShow: () => setDeviceLimit({ q: limitKey, n: deviceLimit.n + DEVICE_PAGE }),
            }
          : undefined,
      note: !local
        ? tMail.find.onDeviceSearching
        : local.unsupported.length > 0
          ? demo
            ? tMail.find.onDeviceOnlyDemo(local.unsupported[0]!)
            : tMail.find.onDeviceOnly(local.unsupported[0]!)
          : here.length === 0
            ? demo
              ? tMail.find.onDeviceNoneDemo
              : tMail.find.onDeviceNone
            : undefined,
    };
    if (demo) return [device];
    const mailbox: ListSection = {
      id: 'mailbox',
      label: tMail.find.inMailbox,
      threads: there,
      note:
        box.error === 'network'
          ? tMail.find.inMailboxOffline
          : box.loading && there.length === 0
            ? tMail.find.inMailboxLoading
            : there.length === 0 && box.error
              ? tMail.find.inMailboxError
              : there.length === 0
                ? tMail.find.inMailboxNone
                : undefined,
    };
    return [device, mailbox];
  };

  const listPane = (
    <>
      {demo ? <p className={styles.notice}>{t.mail.page.demo}</p> : null}
      <form
        className={styles.toolbar}
        ref={searchForm}
        onSubmit={(e) => {
          e.preventDefault();
          setRecent(rememberSearch(draft));
          if (draft.trim()) setQueueOpen(false);
          update({ q: draft.trim(), thread: null });
        }}
        role="search"
      >
        {accounts.length > 1 ? (
          <div className={styles.picker}>
            <SelectField
              label={t.mail.page.account}
              value={account.key}
              onChange={(e) => update({ account: e.target.value, thread: null })}
            >
              {accounts.map((a, i) => (
                <option key={a.key} value={a.key}>
                  {a.email ?? t.mail.page.accountN(i + 1)}
                </option>
              ))}
            </SelectField>
          </div>
        ) : null}
        {wide ? null : (
          <div className={styles.picker}>
            <SelectField
              label={t.mail.page.label}
              value={inQueue ? 'view:waiting' : savedQuery ? `q:${savedQuery}` : labelId}
              disabled={query !== '' && !savedQuery}
              onChange={(e) => {
                const v = e.target.value;
                setQueueOpen(v === 'view:waiting');
                if (v === 'view:waiting') update({ q: null, thread: null });
                else if (v.startsWith('q:')) update({ q: v.slice(2), thread: null });
                else update({ label: v, q: null });
              }}
            >
              {waitingRule !== 'off' ? (
                <option value="view:waiting">
                  {tMail.queue.title}
                  {waiting.length ? ` (${waiting.length})` : ''}
                </option>
              ) : null}
              {labels.map((l) => (
                <option key={l.id} value={l.id}>
                  {labelName(l)}
                  {unreadOf(l) ? ` (${unreadOf(l)})` : ''}
                </option>
              ))}
              {saved.length > 0 ? (
                <optgroup label={tMail.find.saved}>
                  {saved.map((q) => (
                    <option key={q} value={`q:${q}`}>
                      {q}
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </SelectField>
          </div>
        )}
        <div className={styles.search}>
          <TextField
            label={t.mail.page.searchLabel}
            labelHidden
            placeholder={t.mail.page.searchPlaceholder}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            list="mail-suggest"
            autoComplete="off"
          />
          <datalist id="mail-suggest">
            {suggestions.map((x) => (
              <option key={x} value={x} />
            ))}
          </datalist>
        </div>
        {/* The head's "Neue Mail" is the page's one filled button; the search's own is the magnifier, so the field keeps
            the room for its placeholder in the 20 rem list column. */}
        <IconButton type="submit" label={tMail.find.go}>
          <Icon name="search" />
        </IconButton>
        {query ? (
          <Button onClick={() => update({ q: null })}>{t.mail.page.searchEnd}</Button>
        ) : null}
        {query && !isSaved(saved, query) ? (
          <Button
            variant="ghost"
            onClick={() => {
              if (saved.length >= 10) return useUiStore.getState().toast(tMail.find.savedFull);
              setSaved(saveSearch(query));
              useUiStore.getState().toast(tMail.find.savedDone);
            }}
          >
            {tMail.find.save}
          </Button>
        ) : query ? (
          <Button
            variant="ghost"
            onClick={() => {
              setSaved(forgetSearch(query));
              useUiStore.getState().toast(tMail.find.forgotten);
            }}
          >
            {tMail.find.forgetThis}
          </Button>
        ) : null}
        <IconButton label={t.mail.page.refresh} onClick={box.reload} disabled={box.loading}>
          <Icon name="sync" />
        </IconButton>
      </form>
      {/* Quick filters write Gmail operators into the search; shown once a search is typed or running. */}
      {draft.trim() || query ? (
        <div className={styles.row} role="group" aria-label={tMail.find.filters}>
          <Chips>
            {FILTERS.map((f) => (
              <Chip
                key={f}
                label={tMail.find.filter[f] ?? f}
                selected={hasFilter(draft, f)}
                onClick={() => {
                  const next = toggleFilter(draft, f);
                  setRecent(rememberSearch(next));
                  setDraft(next);
                  update({ q: next || null, thread: null });
                }}
              />
            ))}
          </Chips>
        </div>
      ) : null}

      {inQueue ? (
        <div className={styles.queueHead}>
          <p className={styles.hint}>
            {waitingRule === 'starred' ? tMail.queue.ruleStarred : tMail.queue.ruleReply}{' '}
            <Link to={settingsPath('module', 'module-mail', 'waitingRule')}>
              {tMail.queue.change}
            </Link>
          </p>
          {waiting.length > 0 ? (
            <Button
              variant="ghost"
              onClick={() => {
                setWalking(true);
                update({ thread: waiting[0]!.id });
              }}
              data-testid="mail-queue-walk"
            >
              {tMail.queue.walk}
            </Button>
          ) : null}
        </div>
      ) : null}

      {(offerPersonal || (offerPlanAll && onPlan) || canModify) && box.threads.length > 0 ? (
        <div className={styles.row} ref={selectRow}>
          {offerPersonal && !searching && !inQueue ? (
            // One quiet choice instead of a row of chips (stimulus budget): all, from people, invoices, newsletters.
            <div className={styles.picker}>
              <SelectField
                label={tMail.kind.show}
                labelHidden
                value={kind ?? (personalOnly ? 'personal' : 'all')}
                onChange={(e) => {
                  const v = e.target.value;
                  update({
                    personal: v === 'personal' ? '1' : null,
                    kind: kindFilterOf(v) ?? null,
                    thread: null,
                  });
                }}
              >
                <option value="all">{tMail.kind.all}</option>
                <option value="personal">{tMail.plan.personal}</option>
                {KIND_FILTERS.map((k) => (
                  <option key={k} value={k}>
                    {tMail.kind[k]}
                  </option>
                ))}
              </SelectField>
            </div>
          ) : null}
          {offerPlanAll && onPlan && shown.length > 0 ? (
            <Button
              variant="ghost"
              onClick={() =>
                void deletedThreads(shown.map((th) => th.id)).then((d) => {
                  setDeleted(d);
                  setPlanAll(true);
                })
              }
              data-testid="mail-plan-all-open"
            >
              {states?.planner ? tMail.plan.all : tMail.plan.todo.all}
            </Button>
          ) : null}
          {canModify && shown.length > 0 ? (
            <>
              <Button
                variant="ghost"
                onClick={() => {
                  if (selecting) selection.clear();
                  setSelecting(!selecting);
                }}
                data-testid="mail-select"
              >
                {selecting ? tMail.batch.selectEnd : tMail.batch.select}
              </Button>
              {selecting && selected.length < shown.length ? (
                <Button variant="ghost" onClick={selection.selectAll}>
                  {tMail.batch.selectAll}
                </Button>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
      {selecting && selected.length > 0 ? (
        <BatchBar
          account={account}
          targets={selected}
          labelId={query ? '' : labelId}
          confirmMoves={confirmMoves}
          onCancel={() => {
            selection.clear();
            setSelecting(false);
          }}
          onSettled={(failed) => {
            selection.clear();
            for (const id of failed) selection.toggle(id, false);
            // The bar goes away with the selection: focus stays on the page instead of falling to the body.
            if (failed.length === 0)
              selectRow.current?.querySelector<HTMLElement>('[data-testid="mail-select"]')?.focus();
          }}
          onDone={(direction, ids, action) => {
            if (direction === 'do') {
              if (threadId && ids.includes(threadId) && STEPS[action].leaves)
                update({ thread: null });
            }
            // The open thread was part of it: it reloads, so its buttons show the new state.
            if (threadId && ids.includes(threadId)) setViewTick((n) => n + 1);
            box.reload();
          }}
        />
      ) : null}
      {planAll ? (
        <PlanAllDialog
          threads={shown}
          titleOf={(th) => planTitle(account, th)}
          planned={planned}
          deleted={deleted}
          plannerOn={!!states?.planner}
          onClose={() => setPlanAll(false)}
          onPlan={(picked) => {
            setPlanAll(false);
            void planMany(account, picked, box.reload, deleted);
          }}
        />
      ) : null}

      {/* While searching, an unreachable mailbox is a quiet line in its part: the hits on this device still stand. */}
      {box.error && !(searching && box.error === 'network') ? <MailError code={box.error} /> : null}
      {box.fromCache ? <p className={styles.hint}>{t.mail.page.cached}</p> : null}

      {searching ? (
        <ThreadList
          threads={shown}
          sections={searchSections()}
          terms={local?.terms}
          hitLines={hitLines}
          onOpen={openRow}
          menuFor={selecting ? undefined : menuFor}
          planned={planned}
          planLabel={planLabel}
          plannerOn={!!states?.planner}
          onPlan={selecting ? undefined : onPlan}
          titleOf={(th) => planTitle(account, th)}
          invoices={invoices}
          events={selecting ? NO_EVENTS : events}
          currentId={wide ? threadId : undefined}
          selection={selecting ? selection : undefined}
          answered={selecting ? NO_ANSWERED : answered}
          onAnswered={(todoId) => void closeAnswered(todoId)}
          onInvoice={onInvoice}
        />
      ) : shown.length === 0 && box.loading ? (
        <Skeleton height="10rem" />
      ) : shown.length === 0 && !box.error ? (
        <EmptyState
          title={
            inQueue
              ? waitingRule === 'off'
                ? tMail.queue.off
                : tMail.queue.empty
              : query
                ? t.mail.page.emptySearch
                : filteredOut
                  ? kind === 'invoice'
                    ? tMail.kind.emptyInvoice
                    : kind === 'newsletter'
                      ? tMail.kind.emptyNewsletter
                      : tMail.plan.emptyPersonal
                  : t.mail.page.empty
          }
          testId="mail-empty"
          motif={<SignatureMark id="stamp" size={64} />}
        >
          {filteredOut ? (
            <Button onClick={() => update({ personal: null, kind: null })}>
              {kind ? tMail.kind.clear : tMail.plan.clearPersonal}
            </Button>
          ) : null}
        </EmptyState>
      ) : (
        <ThreadList
          threads={shown}
          onOpen={openRow}
          // While picking, rows carry only their checkbox (no menu, no plan or invoice buttons).
          menuFor={selecting ? undefined : menuFor}
          planned={planned}
          planLabel={planLabel}
          plannerOn={!!states?.planner}
          onPlan={selecting ? undefined : onPlan}
          titleOf={(th) => planTitle(account, th)}
          invoices={invoices}
          events={selecting ? NO_EVENTS : events}
          currentId={wide ? threadId : undefined}
          selection={selecting ? selection : undefined}
          answered={selecting ? NO_ANSWERED : answered}
          onAnswered={(todoId) => void closeAnswered(todoId)}
          onInvoice={onInvoice}
        />
      )}
      {box.hasMore ? (
        <div className={styles.row}>
          <Button onClick={box.loadMore} disabled={box.loading}>
            {t.mail.page.more}
          </Button>
        </div>
      ) : null}
    </>
  );

  return (
    <>
      {header}
      {writeUi}
      {wide ? (
        <div className={styles.cols} data-testid="mail-columns">
          <nav className={styles.labelCol} aria-label={t.mail.page.labelsNav}>
            {waitingRule !== 'off' ? (
              <button
                type="button"
                className={styles.labelBtn}
                aria-current={inQueue ? 'true' : undefined}
                onClick={() => {
                  setQueueOpen(true);
                  update({ q: null, thread: null });
                }}
                data-testid="mail-queue"
              >
                <Icon name="hourglass" size={18} />
                <span className={styles.labelName}>{tMail.queue.title}</span>
                {/* A calm count, like a folder's: no colour, no badge that grows louder. */}
                {waiting.length ? (
                  <span className={styles.labelCount}>{waiting.length}</span>
                ) : null}
              </button>
            ) : null}
            {labels.map((l) => (
              <button
                key={l.id}
                type="button"
                className={styles.labelBtn}
                aria-current={l.id === labelId && !query && !inQueue ? 'true' : undefined}
                onClick={() => {
                  setQueueOpen(false);
                  update({ label: l.id, q: null, thread: null });
                }}
              >
                <Icon name={labelIcon(l)} size={18} />
                <span className={styles.labelName}>{labelName(l)}</span>
                {unreadOf(l) ? <span className={styles.labelCount}>{unreadOf(l)}</span> : null}
              </button>
            ))}
            {saved.length > 0 ? (
              <>
                <p className={styles.savedHead}>{tMail.find.saved}</p>
                {saved.map((q) => (
                  <div key={q} className={styles.savedRow}>
                    <button
                      type="button"
                      className={styles.labelBtn}
                      aria-current={q === savedQuery ? 'true' : undefined}
                      onClick={() => update({ q, thread: null })}
                    >
                      <Icon name="search" size={18} />
                      <span className={styles.savedText}>{q}</span>
                    </button>
                    <IconButton
                      label={tMail.find.forget(q)}
                      onClick={() => setSaved(forgetSearch(q))}
                    >
                      <Icon name="close" size={16} />
                    </IconButton>
                  </div>
                ))}
              </>
            ) : null}
          </nav>
          <div className={styles.listCol}>{listPane}</div>
          <section className={styles.reading} aria-label={tMail.view.back}>
            {stepBar}
            {threadView ?? (
              <div className={styles.pickPane} data-testid="mail-pick">
                <EmptyState
                  title={t.mail.page.pickThread}
                  motif={<SignatureMark id="stamp" size={64} />}
                >
                  {shortcuts ? <p>{tMail.finds.pickKeys}</p> : null}
                </EmptyState>
              </div>
            )}
          </section>
        </div>
      ) : (
        listPane
      )}
      <MailSettingsPanel open={panel} onClose={() => setPanel(false)} />
    </>
  );
}
