import { PlanMarkLink, usePlanMarks } from '@/core/entitylinks/PlanMark';
import type { MailFinding } from '@/core/connectors/types';
import { MODULE_HUES, type ModuleHue } from '@/core/modules/types';
import { t } from '@/strings';
import { tMail } from '@/strings.mail';
import {
  Button,
  GroupedList,
  Icon,
  ItemList,
  ItemRow,
  LeadPlate,
  MetaChips,
  useMediaQuery,
  type GroupedListGroup,
  type RowMenuItem,
} from '@/ui';
import type { CachedThreadView } from '../cache';
import { dayGroup, personName, shortWhen, subjectOf, type DayGroup } from '../format';
import type { InvoiceOffer } from '../invoiceRow';
import type { HitLine } from '../searchIndex';
import { AnsweredLine } from './AnsweredLine';
import { Highlight } from './Highlight';
import { EventLine, InvoiceLine } from './InvoiceLine';
import styles from './mail.module.css';

const GROUPS: DayGroup[] = ['today', 'yesterday', 'week', 'older'];

/** Sender plates take a module hue, never slate (the plate's own fallback): the same address always the same hue. */
const SENDER_HUES = MODULE_HUES.filter((h) => h !== 'slate');
function senderHue(email: string): ModuleHue {
  let h = 0;
  for (const c of email.trim().toLowerCase()) h = (h * 31 + c.codePointAt(0)!) >>> 0;
  return SENDER_HUES[h % SENDER_HUES.length]!;
}

/** A part of the search result: „Auf diesem Gerät“ or „Im Postfach“, with a quiet line when it has no rows. */
export interface ListSection {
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

export function ThreadList({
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

export type ThreadListProps = Parameters<typeof ThreadList>[0];
