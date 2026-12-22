import { useBackToPlan } from '@/core/entitylinks/returnTo';
import { useState } from 'react';
import type { MailLabel } from '@/core/mail/types';
import { t } from '@/strings';
import { useModuleStates } from '@/core/modules/activation';
import { Skeleton, useMediaQuery } from '@/ui';
import { DEMO_ACCOUNT, type CachedThreadView } from '../cache';
import { MailSettingsPanel } from '../components/MailSettingsPanel';
import { ThreadView } from '../components/ThreadView';
import { createInvoice, noteReminder, type InvoiceOffer } from '../invoiceRow';
import { emptyCompose } from '../composeState';
import { hasFeature } from '@/core/mail/service';
import { usePageWidthAtLeast } from '@/ui/pageWidth';
import { PlanAllDialog } from '../components/PlanAllDialog';
import { FolderRail } from '../components/FolderRail';
import { ListEmpty } from '../components/ListEmpty';
import { ListTools } from '../components/ListTools';
import { MailHeader } from '../components/MailHeader';
import { QueueHead } from '../components/QueueHead';
import { QueueStepBar } from '../components/QueueStepBar';
import { SearchToolbar } from '../components/SearchToolbar';
import { planMail, planMany, planTitle } from '../planMail';
import styles from '../components/mail.module.css';
import { closeAnswered } from '../answered';
import { forgetSearch } from '../searchHistory';
import { focusedThreadId, useMailKeys } from '../useMailKeys';
import { useMailbox } from '../useMailbox';
import { useMailSummary } from '../useSummary';
import { tMail } from '@/strings.mail';
import { useMailAccounts, useMailLabels } from '../useMailAccounts';
import { useMailPrefs } from '../useMailPrefs';
import { useMailRoute, useOpenLink } from '../useMailRoute';
import { useWaitingQueue } from '../useWaitingQueue';
import { NO_EVENTS, useMailList } from '../useMailList';
import { useListSelection } from '../useListSelection';
import { useSearchDraft } from '../useSearchDraft';
import { searchSections } from '../searchSections';
import { rowMenu } from '../rowMenu';
import { useQueueWalk } from '../useQueueWalk';
import { usePlanAll } from '../usePlanAll';
import { ConnectEmpty } from '../components/ConnectEmpty';
import { ListBatchBar } from '../components/ListBatchBar';
import { ListBody } from '../components/ListBody';
import { MailWriteUi, type ComposeOpen } from '../components/MailWriteUi';
import { PickPane } from '../components/PickPane';

const NO_ANSWERED: ReadonlyMap<string, string> = new Map();

/** Page width (rem) from which folders, list and reading pane stand side by side: 13 + 20 + 24 rem and two gaps. */
const MAIL_COLUMNS_REM = 59;

export default function MailPage() {
  const route = useMailRoute();
  const { params, labelId, query, threadId, personalOnly, kind, queueOpen, setQueueOpen, update } =
    route;
  // L6: opened from the plan, the back control returns to that day's room (once).
  const { back: backToPlan, toPlan } = useBackToPlan();
  const prefs = useMailPrefs();
  const { waitingRule, offerPersonal, offerPlanAll, confirmMoves, shortcuts } = prefs;
  const { live, accounts } = useMailAccounts();
  const account = accounts.find((a) => a.key === params.get('account')) ?? accounts[0];
  const states = useModuleStates();
  const planLabel = states?.planner ? tMail.plan.action : tMail.plan.asTodo;
  const canPlan = !!states?.todos;
  const { planned, planAll, setPlanAll, deleted, openPlanAll } = usePlanAll(account);
  const search = useSearchDraft(query);
  const [panel, setPanel] = useState(false);
  const [compose, setCompose] = useState<ComposeOpen | undefined>();
  const labels = useMailLabels(account);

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
  const { waiting, doneWith: markWith } = useWaitingQueue(account, waitingRule);
  const list = useMailList({
    account,
    query,
    searching,
    inQueue,
    personalOnly,
    kind,
    box,
    waiting,
    canPlan,
    prefs,
  });
  const { local, localIds, shown, senders, hitLines, invoices, events, answered } = list;
  // Three columns follow the room the page really has (sidebar, rail and window all count); outside a page container the window decides.
  const pageWide = usePageWidthAtLeast(MAIL_COLUMNS_REM);
  const windowWide = useMediaQuery('(min-width: 1200px)');
  const wide = pageWide ?? windowWide;
  const viewKey = `${account?.key}|${labelId}|${query}|${personalOnly}|${kind}|${inQueue}`;
  const { selecting, setSelecting, selectRow, selection, selected } = useListSelection(
    shown,
    box.loading,
    viewKey,
  );
  // Bumped when a batch changed the thread open beside the list: it loads again with its new labels.
  const [viewTick, setViewTick] = useState(0);
  // An unsure invoice row asked for the sheet: the thread opens with it (never a write without a look).
  const [startInvoice, setStartInvoice] = useState<string | undefined>();
  // The filter hides every mail loaded so far: say so and offer the way back, never a bare „empty“.
  const filteredOut =
    !inQueue && (personalOnly || !!kind) && offerPersonal && box.threads.length > 0;
  const { setWalking, walkIndex, walkOn } = useQueueWalk(waiting, inQueue, threadId, update);

  useOpenLink(params, route.setParams, account?.key);

  const canWrite =
    !!account && (hasFeature(account, 'mail-send') || hasFeature(account, 'mail-modify'));
  // Page-level keys; the open thread adds its own (archive, star, reply …) in `ThreadView`.
  const newMail =
    canWrite && account
      ? () => setCompose({ state: emptyCompose(), title: tMail.write.compose.titleNew, account })
      : undefined;
  useMailKeys(shortcuts && !!account, {
    compose: () => newMail?.(),
    search: () => search.searchForm.current?.querySelector<HTMLInputElement>('input')?.focus(),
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
    <MailHeader
      unread={summary && summary.total > 0 ? summary.unread : undefined}
      onCompose={newMail}
      onSettings={() => setPanel(true)}
      besideContent={!!account && !threadId}
    />
  );
  const settingsPanel = <MailSettingsPanel open={panel} onClose={() => setPanel(false)} />;

  if (live && accounts.length === 0)
    return (
      <>
        {header}
        <ConnectEmpty />
        {settingsPanel}
      </>
    );
  if (!account)
    return (
      <>
        {header}
        <Skeleton height="8rem" />
        {settingsPanel}
      </>
    );

  const writeUi = <MailWriteUi compose={compose} setCompose={setCompose} />;

  const threadView = threadId ? (
    <ThreadView
      key={`${account.key}|${threadId}|${startInvoice === threadId ? 'invoice' : ''}|${viewTick}`}
      account={account}
      threadId={threadId}
      cacheBodies={prefs.cacheBodies}
      autoLoadImages={prefs.images}
      labels={labels}
      confirmMoves={confirmMoves}
      localAi={prefs.localAi}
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

  const doneWith = (th: CachedThreadView, how: 'done' | 'later') => markWith(account, th, how);
  const stepBar =
    walkIndex >= 0 ? (
      <QueueStepBar
        account={account}
        waiting={waiting}
        index={walkIndex}
        onMark={doneWith}
        walkOn={walkOn}
        onLeave={() => {
          setWalking(false);
          update({ thread: null });
        }}
      />
    ) : null;

  // Phone and narrow windows: the mail replaces the list. From 59 rem of page both stay (see below).
  if (threadId && !wide)
    return (
      <>
        {header}
        {writeUi}
        {stepBar}
        {threadView}
        {settingsPanel}
      </>
    );

  const canModify = hasFeature(account, 'mail-modify');
  const onPlan = canPlan
    ? (th: CachedThreadView) => void planMail(account, th, box.reload)
    : undefined;
  const menuFor = rowMenu({
    account,
    reload: box.reload,
    inQueue,
    canModify,
    planned,
    planLabel,
    onPlan,
    doneWith,
  });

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
  // While picking, rows carry only their checkbox (no menu, no plan or invoice buttons).
  const rowProps = {
    threads: shown,
    onOpen: openRow,
    menuFor: selecting ? undefined : menuFor,
    planned,
    planLabel,
    plannerOn: !!states?.planner,
    onPlan: selecting ? undefined : onPlan,
    titleOf: (th: CachedThreadView) => planTitle(account, th),
    invoices,
    events: selecting ? NO_EVENTS : events,
    currentId: wide ? threadId : undefined,
    selection: selecting ? selection : undefined,
    answered: selecting ? NO_ANSWERED : answered,
    onAnswered: (todoId: string) => void closeAnswered(todoId),
    onInvoice,
  };

  const listPane = (
    <>
      {demo ? <p className={`${styles.notice} ${styles.besideMenu}`}>{t.mail.page.demo}</p> : null}
      <SearchToolbar
        accounts={accounts}
        accountKey={account.key}
        first={!demo}
        wide={wide}
        inQueue={inQueue}
        query={query}
        labelId={labelId}
        labels={labels}
        unreadOf={unreadOf}
        waitingRule={waitingRule}
        waitingCount={waiting.length}
        search={search}
        senders={senders}
        loading={box.loading}
        onReload={box.reload}
        setQueueOpen={setQueueOpen}
        update={update}
      />

      {inQueue ? (
        <QueueHead
          waitingRule={waitingRule}
          onWalk={
            waiting.length > 0
              ? () => {
                  setWalking(true);
                  update({ thread: waiting[0]!.id });
                }
              : undefined
          }
        />
      ) : null}

      {(offerPersonal || (offerPlanAll && onPlan) || canModify) && box.threads.length > 0 ? (
        <ListTools
          rowRef={selectRow}
          showKind={offerPersonal && !searching && !inQueue}
          kind={kind}
          personalOnly={personalOnly}
          update={update}
          planAllLabel={states?.planner ? tMail.plan.all : tMail.plan.todo.all}
          onPlanAll={
            offerPlanAll && onPlan && shown.length > 0
              ? () => openPlanAll(shown.map((th) => th.id))
              : undefined
          }
          showSelect={canModify && shown.length > 0}
          selecting={selecting}
          showSelectAll={selecting && selected.length < shown.length}
          onToggleSelect={() => {
            if (selecting) selection.clear();
            setSelecting(!selecting);
          }}
          onSelectAll={selection.selectAll}
        />
      ) : null}
      {selecting && selected.length > 0 ? (
        <ListBatchBar
          account={account}
          selected={selected}
          labelId={query ? '' : labelId}
          confirmMoves={confirmMoves}
          selection={selection}
          setSelecting={setSelecting}
          selectRow={selectRow}
          threadId={threadId}
          update={update}
          onOpenChanged={() => setViewTick((n) => n + 1)}
          reload={box.reload}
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

      <ListBody
        box={box}
        searching={searching}
        rows={rowProps}
        sections={
          searching
            ? searchSections({
                shown,
                localIds,
                local,
                demo,
                box,
                onShowMore: list.showMoreOnDevice,
              })
            : undefined
        }
        terms={local?.terms}
        hitLines={hitLines}
        empty={
          <ListEmpty
            inQueue={inQueue}
            waitingRule={waitingRule}
            query={query}
            filteredOut={filteredOut}
            kind={kind}
            onClearFilter={() => update({ personal: null, kind: null })}
          />
        }
      />
    </>
  );

  return (
    <>
      {header}
      {writeUi}
      {wide ? (
        <div className={styles.cols} data-testid="mail-columns">
          <FolderRail
            showQueue={waitingRule !== 'off'}
            inQueue={inQueue}
            waitingCount={waiting.length}
            labels={labels}
            labelId={labelId}
            query={query}
            unreadOf={unreadOf}
            saved={search.saved}
            savedQuery={search.savedQuery}
            onQueue={() => {
              setQueueOpen(true);
              update({ q: null, thread: null });
            }}
            onLabel={(id) => {
              setQueueOpen(false);
              update({ label: id, q: null, thread: null });
            }}
            onSaved={(q) => update({ q, thread: null })}
            onForget={(q) => search.setSaved(forgetSearch(q))}
          />
          <div className={styles.listCol}>{listPane}</div>
          <section className={styles.reading} aria-label={tMail.view.back}>
            {stepBar}
            {threadView ?? <PickPane shortcuts={shortcuts} />}
          </section>
        </div>
      ) : (
        listPane
      )}
      {settingsPanel}
    </>
  );
}
