import { formatBytes } from '@/core/i18n/format';
import { tDeadline } from '@/strings.deadline';
import { useBackToPlan } from '@/core/entitylinks/returnTo';
import { useLiveQuery } from 'dexie-react-hooks';
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { blobKeys, getBlob, pruneBlobs } from '@/core/blobs';
import { getPlatform } from '@/core/platform';
import { formatDay, today } from '@/core/time/dates';
import { StartDataMenu } from '@/core/importer/StartDataMenu';
import { t } from '@/strings';
import {
  Button,
  categoryColor,
  EmptyState,
  FolderTabs,
  Icon,
  IconButton,
  ItemList,
  ItemRow,
  PageAction,
  PageHeader,
  SplitView,
  Tabs,
  TextField,
  useAdvancedMenuItem,
  useOpenParam,
  useSplitView,
} from '@/ui';
import { SignatureMark } from '@/ui/identity';
import { DeadlineKind } from '../components/DeadlineKind';
import { DeadlineTimeline } from '../components/DeadlineTimeline';
import { DocumentDetail } from '../components/DocumentDetail';
import { DocumentEditor, type DocumentTarget } from '../components/DocumentEditor';
import { RenewDialog } from '../components/RenewDialog';
import { VaultHead } from '../components/VaultHead';
import {
  cancelDeadline,
  canRenew,
  dateKind,
  endOf,
  filterDocuments,
  nextRelevantDate,
  safeFileName,
  sortDocuments,
  statusOf,
} from '../logic';
import { documentRepo, keepBlobIds } from '../repo';
import { dropIncoming, useIncoming, viewIncoming } from '../incoming';
import styles from './VaultPage.module.css';
import type { DocCategory, VaultDocument } from '../schema';
import { categoryLabel, categoryOfDoc, countByResolved } from '../categories';
import { CategoryDialog } from '../components/CategoryDialog';
import { useCategories } from '../useCategories';
import type { Stored } from '@/core/db/types';
import { tVault } from '@/strings.vault';

type View = 'documents' | 'deadlines';

async function download(id: string, name: string) {
  const blob = await getBlob(id);
  if (!blob) return;
  await getPlatform().saveFile({
    fileName: safeFileName(name),
    data: blob,
    mime: blob.type || 'application/octet-stream',
  });
}

/** A date segment of a card's meta line: never broken between day, month and year (U53). */
const dated = (text: string) => <span className={styles.nowrap}>{text}</span>;

/** The card's meta line: its parts joined with " · ", empty parts left out. */
function metaLine(parts: (ReactNode | undefined)[]) {
  return parts.filter(Boolean).map((part, i) => (
    <Fragment key={i}>
      {i > 0 ? ' · ' : null}
      {part}
    </Fragment>
  ));
}

export default function VaultPage() {
  const docs = useLiveQuery(() => documentRepo.active().toArray(), []);
  const files = useLiveQuery(async () => new Set(await blobKeys()), []);
  const [category, setCategory] = useState<DocCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const cats = useCategories();
  // Which way the folder dialog opens: the list, or straight to "Neue Kategorie" (the "+" beside the tabs).
  const [managing, setManaging] = useState<false | 'list' | 'new'>(false);
  // The id only: the dialog works on the row as the list holds it now.
  const [renewing, setRenewing] = useState<string | null>(null);
  // The row "Verlängert" was pressed in. After a renewal its button is gone with the new term, so the focus goes
  // to the row's own button (its title) instead of nowhere: once, right after the dialog has closed.
  const renewal = useRef<{ id: string; row: Element | null; end?: string; saved: boolean }>(
    undefined,
  );
  const startRenew = (d: Stored<VaultDocument>, from?: Element) => {
    renewal.current = { id: d.id, row: from?.closest('li') ?? null, end: endOf(d), saved: false };
    setRenewing(d.id);
  };
  // Written, and waiting for the list to show it. The dialog stays open until then, so the list re-sorts while the
  // focus is still in the dialog: the title is announced once, never moved away under the focus and set again.
  const [settling, setSettling] = useState<{ id: string; end?: string } | null>(null);
  const closeRenew = () => {
    const r = renewal.current;
    if (r?.saved) setSettling({ id: r.id, end: r.end });
    else setRenewing(null);
  };
  // Master–detail (layout `split`): on a wide page a document shows in the panel beside the folders, below that
  // width the folder opens its dialog (a sheet on the phone).
  const wide = useSplitView();
  const [picked, setPicked] = useState<string | null>(null);
  const [target, setTarget] = useState<DocumentTarget>(null);
  useOpenParam((id) => documentRepo.get(id), setTarget);
  const [params, setParams] = useSearchParams();
  const day = today();
  // "Ablage" files by folder; "Fristen" lays every date on one rail. The view lives in the address, so a reload or
  // a link comes back to it (FOCUS checklist 5); "Ablage" is the address without one.
  const view: View = params.get('view') === 'deadlines' ? 'deadlines' : 'documents';
  const setView = (next: View) =>
    setParams(
      (p) => {
        const q = new URLSearchParams(p);
        if (next === 'deadlines') q.set('view', next);
        else q.delete('view');
        return q;
      },
      { replace: true },
    );

  // L1b: a file from Downloads („Zu Unterlagen …“), held in memory only (`../incoming`), opens „Unterlage eintragen“
  // prefilled. Leaving the page drops it; so does every way the dialog closes without „Speichern“.
  const incoming = useIncoming();
  useEffect(() => viewIncoming(), []);
  // Nothing held (a reload, an old link): the address forgets the hand-over.
  const staleIncoming = params.get('incoming') !== null && incoming === null;
  useEffect(() => {
    if (!staleIncoming) return;
    setParams(
      (p) => {
        const q = new URLSearchParams(p);
        q.delete('incoming');
        return q;
      },
      { replace: true },
    );
  }, [staleIncoming, setParams]);
  const fromDownloads = params.get('incoming') ? incoming : null;
  const openTarget =
    target ?? (params.get('new') || fromDownloads ? { draft: true as const } : null);
  // L6: opened from the plan's „Ganz öffnen“, the first close returns to that day's room.
  const { back: backToPlan } = useBackToPlan();
  const closeEditor = () => {
    setTarget(null);
    dropIncoming();
    // Only "new" ends with the editor: the view stays.
    if (params.get('new') || params.get('incoming'))
      setParams(
        (p) => {
          const q = new URLSearchParams(p);
          q.delete('new');
          q.delete('incoming');
          return q;
        },
        { replace: true },
      );
    // Last: the page's own parameters first, so its relative navigation never replaces the way back.
    backToPlan();
  };

  // Files of documents that were deleted on another device are dead weight here.
  // A document deleted here stays restorable for the chosen keep time, so its file stays too.
  const keep = useLiveQuery(() => keepBlobIds(), []);
  useEffect(() => {
    if (keep) void pruneBlobs(keep);
  }, [keep]);

  const live = useMemo(() => new Set(cats.map((c) => c.id)), [cats]);
  const names = tVault.categories;
  const labels = useMemo(
    () => new Map(cats.map((c) => [c.id, categoryLabel(c, names)])),
    [cats, names],
  );
  const nameOf = (id: DocCategory) => labels.get(id) ?? categoryLabel(undefined, names);
  // A folder removed (here or on another device) is no filter any more: back to all.
  if (category !== 'all' && !live.has(category)) setCategory('all');
  const shown = useMemo(
    () =>
      sortDocuments(
        filterDocuments(docs ?? [], {
          category,
          query,
          shownCategory: (d) => categoryOfDoc(d, live),
          categoryName: (id) => labels.get(id) ?? '',
        }),
        day,
      ),
    [docs, category, query, day, live, labels],
  );

  const counts = countByResolved(docs ?? [], cats);
  // A chosen folder with nothing in it (a new one): its own calm empty state with the one next step.
  const emptyFolder = category !== 'all' && !query.trim() && (counts.get(category) ?? 0) === 0;
  // The folder tabs: what holds documents, every folder the user made (also while empty, so a new one shows) and
  // the one that is chosen. Empty built-in folders wait in the editor's list; they are no filter worth a tab.
  const tabCats = cats.filter(
    (c) => (counts.get(c.id) ?? 0) > 0 || (!c.builtin && !c.fixed) || c.id === category,
  );
  const none = !!docs && docs.length === 0;
  // The panel shows the document that was picked; before that the page shows no note and no full detail (they are
  // not for whoever happens to look at the screen when the page opens). A pick ends when its folder leaves the
  // list (filter, search, delete): the panel never opens again by itself.
  const listed = view === 'deadlines' ? (docs ?? []) : shown;
  const detail = picked ? listed.find((d) => d.id === picked) : undefined;
  if (picked && docs && !detail) setPicked(null);
  // The row "Verlängert" was opened for, as stored now. Gone or without an end (another device): the dialog ends
  // and does not come back by itself.
  const renewDoc = renewing ? docs?.find((d) => d.id === renewing && endOf(d)) : undefined;
  if (renewing && docs && !renewDoc) setRenewing(null);
  if (settling && docs) {
    const now = docs.find((d) => d.id === settling.id);
    if (!now || endOf(now) !== settling.end) {
      setSettling(null);
      setRenewing(null);
    }
  }
  useEffect(() => {
    if (!settling) return;
    // The write has landed; should the list not follow (another device changed it back meanwhile), close anyway.
    const late = setTimeout(() => {
      setSettling(null);
      setRenewing(null);
    }, 1500);
    return () => clearTimeout(late);
  }, [settling]);
  useEffect(() => {
    const r = renewal.current;
    if (renewing || !r) return;
    renewal.current = undefined;
    if (!r.saved) return;
    // The row's own button: on the rail its title (found by comparing ids, never by a selector built from one: an
    // imported id may hold any character), in a folder the row the click came from. The native dialog gave the
    // focus back to "Verlängert", which the new term took away: nothing was announced before this.
    const title =
      Array.from(document.querySelectorAll<HTMLElement>('[data-doc-id]')).find(
        (el) => el.dataset.docId === r.id,
      ) ?? (r.row?.isConnected ? r.row.querySelector<HTMLElement>('[data-row]') : null);
    title?.focus();
  }, [renewing]);

  const advancedItem = useAdvancedMenuItem('vault');
  return (
    <>
      <PageHeader
        title={tVault.title}
        besideContent={!none}
        views={
          // Two views, no counts on them: what needs a look is the one line under the figure (FOCUS checklist 9).
          <Tabs
            label={tVault.views.label}
            value={view}
            options={[
              { value: 'documents' as const, label: tVault.views.documents },
              { value: 'deadlines' as const, label: tVault.views.deadlines },
            ]}
            onChange={setView}
          />
        }
      >
        {/* While nothing is filed, the empty state holds the one filled step. */}
        <PageAction
          short={t.vault.meta.quickAdd}
          variant={none ? 'secondary' : 'primary'}
          onClick={() => setTarget({ draft: true })}
        >
          <Icon name="plus" size={18} />
          {tVault.add}
        </PageAction>
        <StartDataMenu
          moduleId="vault"
          items={[
            // Also here, so the folders can be set up before the first document is filed.
            {
              id: 'categories',
              label: tVault.categoryAdmin.manage,
              onSelect: () => setManaging('list'),
            },
            advancedItem,
          ]}
        />
      </PageHeader>
      <VaultHead docs={docs ?? []} day={day} />
      {none || view === 'deadlines' ? null : (
        <div className={styles.filters}>
          {/* The first row of the page: on the phone the "⋯" menu lies beside it (`besideContent`). */}
          <div className={styles.first}>
            <TextField
              label={tVault.search}
              labelHidden
              placeholder={tVault.search}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              data-list-search
            />
          </div>
          <FolderTabs
            label={tVault.category}
            value={category}
            onChange={setCategory}
            nowrap
            testId="vault-folders"
            tabs={[
              {
                id: 'all',
                label: tVault.labelCount(tVault.allCategories, docs?.length ?? 0),
              },
              ...tabCats.map((c) => ({
                id: c.id,
                label: tVault.labelCount(categoryLabel(c, names), counts.get(c.id) ?? 0),
                color: categoryColor(c.tone),
                icon: <Icon name={c.icon} size={14} />,
              })),
            ]}
          >
            <IconButton label={tVault.categoryAdmin.add} onClick={() => setManaging('new')}>
              <Icon name="plus" size={18} />
            </IconButton>
            <IconButton label={tVault.categoryAdmin.manage} onClick={() => setManaging('list')}>
              <Icon name="edit" size={18} />
            </IconButton>
          </FolderTabs>
        </div>
      )}
      <p
        className={styles.privacy}
        data-testid="vault-local"
        // In "Fristen" no search row lies above it: this line is the first row beside the phone's "⋯" menu.
        data-first={view === 'deadlines' || undefined}
      >
        <Icon name="lock" size={16} />
        <span>{tVault.privacyLine}</span>
      </p>
      <SplitView
        enabled={wide && detail !== undefined}
        asideLabel={tVault.detail.label}
        aside={
          detail ? (
            <DocumentDetail
              doc={detail}
              day={day}
              hasFile={files?.has(detail.id) ?? false}
              categoryName={nameOf(categoryOfDoc(detail, live))}
              onEdit={() => setTarget(detail)}
              onClose={() => setPicked(null)}
            />
          ) : null
        }
      >
        {docs && view === 'deadlines' && !none ? (
          <DeadlineTimeline
            docs={docs}
            day={day}
            current={wide ? detail?.id : undefined}
            onOpen={(d) => (wide ? setPicked(d.id) : setTarget(d))}
            onRenew={(d) => startRenew(d)}
          />
        ) : null}
        {view === 'documents' || none ? (
          <>
            {docs && shown.length === 0 ? (
              <EmptyState
                title={
                  none
                    ? tVault.empty
                    : emptyFolder
                      ? tVault.categoryAdmin.emptyFolder(nameOf(category))
                      : tVault.emptyFiltered
                }
                testId="vault-empty"
                motif={<SignatureMark id="folderTab" size={64} />}
              >
                {none || emptyFolder ? (
                  <Button variant="primary" onClick={() => setTarget({ draft: true })}>
                    {none ? tVault.addFirst : tVault.add}
                  </Button>
                ) : null}
              </EmptyState>
            ) : null}
            {shown.length > 0 ? (
              <ItemList layout="grid" label={tVault.title}>
                {shown.map((d) => {
                  const state = statusOf(d, day);
                  const end = endOf(d);
                  const deadline = cancelDeadline(d);
                  const hasFile = files?.has(d.id) ?? false;
                  return (
                    <ItemRow
                      key={d.id}
                      className={styles.doc}
                      signatureBlock="vault-doc"
                      title={d.title}
                      current={wide && detail?.id === d.id}
                      onOpen={() => (wide ? setPicked(d.id) : setTarget(d))}
                      // No plan mark on the row: it broke the page's stimulus budget, so „Im Plan · Mi“ is in the
                      // detail only (package 10b, hand-off 10 „Stimulus“).
                      meta={metaLine([
                        nameOf(categoryOfDoc(d, live)),
                        d.provider,
                        end
                          ? dated(`${tVault.endLabel}: ${formatDay(end, 'd. MMM yyyy')}`)
                          : undefined,
                        deadline && state === 'missed'
                          ? dated(tDeadline.get().missedOn(formatDay(deadline, 'd. MMM yyyy')))
                          : deadline && state !== 'expired'
                            ? dated(
                                `${tVault.deadlineLabel}: ${formatDay(deadline, 'd. MMM yyyy')}`,
                              )
                            : undefined,
                        d.fileName
                          ? `${d.fileName}${d.fileSize !== undefined ? ` (${formatBytes(d.fileSize)})` : ''}${hasFile ? '' : ` · ${tVault.fileElsewhere}`}`
                          : undefined,
                      ])}
                      end={
                        <>
                          {/* The same words as on the rail of "Fristen". */}
                          {end ? (
                            <DeadlineKind
                              state={state}
                              kind={dateKind(d, day)}
                              date={nextRelevantDate(d, day) ?? end}
                              day={day}
                              folder
                            />
                          ) : null}
                          {canRenew(d, state, day) ? (
                            <Button
                              size="sm"
                              aria-label={tVault.renewAria(d.title)}
                              onClick={(e) => startRenew(d, e.currentTarget)}
                            >
                              {tVault.renew}
                            </Button>
                          ) : null}
                          {hasFile && d.fileName ? (
                            <Button
                              variant="ghost"
                              aria-label={`${tVault.download}: ${d.title}`}
                              onClick={() => void download(d.id, d.fileName!)}
                            >
                              <Icon name="download" size={18} />
                            </Button>
                          ) : null}
                        </>
                      }
                    />
                  );
                })}
              </ItemList>
            ) : null}
          </>
        ) : null}
      </SplitView>
      <RenewDialog
        doc={renewDoc ?? null}
        onClose={closeRenew}
        onSaved={() => {
          if (renewal.current) renewal.current.saved = true;
        }}
      />
      <DocumentEditor
        target={openTarget}
        onClose={closeEditor}
        cats={cats}
        defaultCategory={category === 'all' ? undefined : category}
        incoming={target ? undefined : (fromDownloads ?? undefined)}
      />
      <CategoryDialog
        open={managing !== false}
        startNew={managing === 'new'}
        onCreated={(id) => {
          // The new folder shows as itself, with its own empty state, not as an empty search.
          setQuery('');
          setCategory(id);
        }}
        onClose={() => setManaging(false)}
        cats={cats}
        docs={docs}
      />
    </>
  );
}
