import { useLiveQuery } from 'dexie-react-hooks';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { Link } from 'react-router';
import { dateTimeFormat } from '@/core/i18n/format';
import { useModuleStates } from '@/core/modules/activation';
import { getPlatform } from '@/core/platform';
import { saveCapture } from '@/quickCapture/targets';
import { announceSaved } from '@/quickCapture/ui/announceSaved';
import { useUiStore } from '@/stores/ui';
import type { ExchangeDevice, ExchangeService } from '@/core/platform/types';
import { settingsPath } from '@/core/settings/registry/paths';
import { deleteWithUndo } from '@/core/undo/withToast';
import { queuedLines } from '@/core/exchange/lines';
import { t } from '@/strings';
import {
  Button,
  Checkbox,
  EmptyState,
  Icon,
  IconButton,
  LeadPlate,
  PageAction,
  PageHeader,
  Segmented,
  TextArea,
} from '@/ui';
import { hostOf, openable, PHONE_PEER, type PhoneProblem } from '../logic';
import { now } from '@/core/time/now';
import { itemRepo } from '../repo';
import { refreshFiles, refreshPc, sendRequested } from '../services';
import { useExchangeView } from '../state';
import { pickProblem, shown } from '../files';
import { AskingBar, FileCard, FolderLine, askingOf, pickAndSend } from './FileCards';
import { ClipSend, SpaceLine } from './ClipSend';
import {
  DeviceTile,
  DropZone,
  FirstRun,
  KindTiles,
  PairPicture,
  widenProblem,
  wordOf,
  type Bond,
} from './Stage';
import styles from '../exchange.module.css';
import { tExchange } from '@/strings.exchange';

type Stored = NonNullable<Awaited<ReturnType<typeof itemRepo.get>>>;

/**
 * Device exchange: first a pictured first run (pair → allow at the PC → share), then a stage with the devices and,
 * on the PC, a large drop zone; below it one conversation with a paired device (cards by kind, newest at the bottom,
 * a kind filter) and one bar to send a note or a link. No read receipts, no typing indicator, no counters in the head.
 */
export default function ExchangePage() {
  const ex = getPlatform().exchange;
  return (
    <>
      {ex.side === 'pc' ? <PcView ex={ex} /> : null}
      {ex.side === 'phone' ? <PhoneView ex={ex} /> : null}
      {ex.side === null ? (
        <>
          <PageHeader title={t.exchange.meta.name} />
          <EmptyState title={tExchange.unsupported} />
        </>
      ) : null}
    </>
  );
}

/**
 * The page's head with its one action, „Datei“ (package 2c): the file dialog on the PC, the
 * system picker on the phone (there the plus of the bottom bar). Lines about what did not go
 * land in `onLines`.
 */
function Head({
  ex,
  peer,
  onLines,
}: {
  ex: ExchangeService;
  peer: string | null;
  onLines: (lines: string[]) => void;
}) {
  return (
    <PageHeader title={t.exchange.meta.name}>
      {peer !== null ? (
        <PageAction
          short={tExchange.files.pick}
          plusName={tExchange.files.pickName}
          variant="secondary"
          testId="exchange-pick"
          onClick={() => void pickAndSend(ex, peer).then(onLines)}
        >
          <Icon name="plus" size={18} />
          {tExchange.files.pick}
        </PageAction>
      ) : null}
    </PageHeader>
  );
}

function PcView({ ex }: { ex: ExchangeService }) {
  const pc = useExchangeView((s) => s.pc);
  const granted = (pc?.devices ?? []).filter((d) => d.on);
  const [chosen, setChosen] = useState<string | null>(null);
  const device = granted.find((d) => d.id === chosen) ?? granted[0];
  const [lines, setLines] = useState<string[]>([]);
  const tidy = useUiStore((s) => s.pictures === 'tidy');
  const head = (peer: string | null) => <Head ex={ex} peer={peer} onLines={setLines} />;

  if (!pc) return head(null);
  if (!pc.running) {
    return (
      <>
        {head(null)}
        <FirstRun side="pc" current={1} hubOff>
          <Link to={settingsPath('sync', 'sync')}>{tExchange.pc.hubOn}</Link>
        </FirstRun>
      </>
    );
  }
  if (pc.devices.length === 0) {
    return (
      <>
        {head(null)}
        <FirstRun side="pc" current={1}>
          <Link to={settingsPath('sync', 'sync')}>{tExchange.pc.pair}</Link>
        </FirstRun>
      </>
    );
  }
  if (!pc.enabled || !device)
    return (
      <>
        {head(null)}
        <FirstRun
          side="pc"
          current={2}
          phoneName={pc.devices.length === 1 ? pc.devices[0]!.name : undefined}
        >
          <Setup ex={ex} devices={pc.devices} enabled={pc.enabled} />
        </FirstRun>
      </>
    );
  const choosing = granted.length > 1;
  return (
    <>
      {head(device.id)}
      {/* a fresh history per device: no cards of the last one read out as new */}
      <Conversation
        key={device.id}
        ex={ex}
        peer={device.id}
        side="pc"
        lines={lines}
        setLines={setLines}
        stage={({ dragging, pick }) => (
          <div className={styles.stage}>
            <div className={styles.stageDevices}>
              <PairPicture bond={bondOf(device)} side="pc" phoneName={device.name} />
              <ul className={styles.deviceTiles} aria-label={tExchange.stage.devices}>
                {pc.devices.map((d) => (
                  <DeviceTile
                    key={d.id}
                    ex={ex}
                    device={d}
                    chosen={d.id === device.id}
                    onChoose={choosing && d.on ? () => setChosen(d.id) : undefined}
                    bare={pc.devices.length === 1 && !tidy}
                  />
                ))}
              </ul>
            </div>
            <div className={styles.stageDrop}>
              <DropZone dragging={dragging} onPick={() => pick()} />
              <FolderLine ex={ex} />
            </div>
          </div>
        )}
      />
    </>
  );
}

/** The bond the PC's stage draws to the chosen device. */
function bondOf(d: ExchangeDevice): Bond {
  const word = wordOf(d);
  return word === 'connected' ? 'open' : word === 'off' ? 'paired' : word;
}

/**
 * Step 2 at the PC: which devices may exchange. Preselected only when exactly one is paired. The button only asks
 * the shell; the step stays „Jetzt“ until the shell reports the grant (its native dialog can still say no).
 */
function Setup({
  ex,
  devices,
  enabled,
}: {
  ex: ExchangeService;
  devices: ExchangeDevice[];
  enabled: boolean;
}) {
  const [picked, setPicked] = useState<string[]>(() =>
    devices.length === 1 ? devices.map((d) => d.id) : devices.filter((d) => d.on).map((d) => d.id),
  );
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fmt = useMemo(() => dateTimeFormat({ dateStyle: 'medium' }), []);

  async function turnOn() {
    setBusy(true);
    setProblem(null);
    try {
      if (!enabled) await ex.setEnabled(true);
      for (const id of picked) {
        const d = devices.find((x) => x.id === id);
        if (d && (!d.on || d.paused)) await ex.setDevice(id, true, false);
      }
      await refreshPc(ex);
    } catch (e) {
      setProblem(widenProblem(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <ul className={styles.pickList}>
        {devices.map((d) => (
          <li key={d.id}>
            <Checkbox
              label={d.name || tExchange.peer.phone}
              description={
                d.lastSeen
                  ? tExchange.pc.lastSeen(fmt.format(new Date(d.lastSeen * 1000)))
                  : undefined
              }
              checked={picked.includes(d.id)}
              onChange={(e) =>
                setPicked((p) => (e.target.checked ? [...p, d.id] : p.filter((x) => x !== d.id)))
              }
            />
          </li>
        ))}
      </ul>
      <Button
        variant="primary"
        disabled={busy || picked.length === 0}
        onClick={() => void turnOn()}
      >
        {tExchange.pc.setupButton}
      </Button>
      {problem ? (
        <p role="status" className={styles.note}>
          {problem}
        </p>
      ) : null}
    </>
  );
}

/** The phone's sentence for why nothing goes right now (or `null`). */
function phoneLine(problem: PhoneProblem | null, minutes: number | null): string | null {
  return problem === 'exchangeOff'
    ? tExchange.phone.exchangeOff
    : problem === 'notGranted'
      ? tExchange.phone.notGranted
      : problem === 'paused'
        ? tExchange.phone.paused
        : problem === 'limit'
          ? tExchange.phone.limit(minutes ?? 60)
          : null;
}

function PhoneView({ ex }: { ex: ExchangeService }) {
  const { problem, minutes, open } = useExchangeView();
  const [lines, setLines] = useState<string[]>([]);
  // has anything been exchanged yet? Then the conversation stays, whatever the PC says now
  const any = useLiveQuery(
    () =>
      itemRepo.table
        .filter((r: Stored) => r.deletedAt === null)
        .limit(1)
        .count(),
    [],
  );
  const notAllowed = problem === 'exchangeOff' || problem === 'notGranted';
  // until it is known whether anything was exchanged, only the head (no conversation that would vanish again)
  if (notAllowed && any === undefined) return <PageHeader title={t.exchange.meta.name} />;
  if (notAllowed && any === 0) {
    // paired, but not allowed at the PC yet: step 2 is the PC's, the phone only says where
    return (
      <>
        <PageHeader title={t.exchange.meta.name} />
        <FirstRun side="phone" current={2}>
          <p className={styles.note} role="status">
            {phoneLine(problem, minutes)}
          </p>
        </FirstRun>
      </>
    );
  }
  if (problem === 'notPaired') {
    return (
      <>
        <PageHeader title={t.exchange.meta.name} />
        <FirstRun side="phone" current={1}>
          <Link to={settingsPath('sync', 'sync')}>{tExchange.phone.pair}</Link>
        </FirstRun>
      </>
    );
  }
  const line = phoneLine(problem, minutes);
  const word: keyof typeof tExchange.stage.word =
    problem === 'paused'
      ? 'paused'
      : problem === 'exchangeOff' || problem === 'notGranted'
        ? 'off'
        : open
          ? 'connected'
          : 'away';
  return (
    <>
      <Head ex={ex} peer="" onLines={setLines} />
      <Conversation
        ex={ex}
        peer={PHONE_PEER}
        side="phone"
        lines={lines}
        setLines={setLines}
        stage={() => (
          <div className={styles.phoneStage}>
            <div className={styles.deviceTile} data-word={word} data-testid="exchange-device">
              <LeadPlate icon="monitor" />
              <span className={styles.deviceText}>
                <span className={styles.deviceName}>{tExchange.peer.pc}</span>
                <span className={styles.deviceWord}>
                  <span className={styles.dot} aria-hidden="true" />
                  {tExchange.stage.word[word]}
                </span>
                {line ? (
                  <span className={styles.deviceLong} role="status">
                    {line}
                  </span>
                ) : null}
              </span>
            </div>
          </div>
        )}
      />
    </>
  );
}

/** The kind filter over the cards (Alle · Links · Dateien · Notizen). */
type KindFilter = 'all' | 'links' | 'files' | 'notes';

function Conversation({
  ex,
  peer,
  side,
  lines,
  setLines,
  stage,
}: {
  ex: ExchangeService;
  peer: string;
  side: 'pc' | 'phone';
  /** What a pick or drop could not send, and file problems (calm lines). */
  lines: string[];
  setLines: (lines: string[]) => void;
  /** The stage above the cards; it learns whether a drag is over the page and how to open the dialog. */
  stage?: (s: { dragging: boolean; pick: () => void }) => ReactNode;
}) {
  // E1: the newest 300 straight from the index, never the whole history into memory
  const rows = useLiveQuery(
    async () =>
      (
        await itemRepo.table
          .orderBy('createdAt')
          .reverse()
          .filter((r: Stored) => r.deletedAt === null && (side === 'phone' || r.peer === peer))
          .limit(300)
          .toArray()
      ).reverse() as Stored[],
    [peer, side],
  );
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [filter, setFilter] = useState<KindFilter>('all');
  const tidy = useUiStore((s) => s.pictures === 'tidy');
  const dragTicket = useRef<Promise<void> | null>(null);
  /** Folders in the last drop (the shell counts them as unreadable; the page says „als ZIP“). */
  const droppedFolders = useRef(0);
  const allFiles = useExchangeView((s) => s.files);
  // the phone has one PC: every file is with it; the PC shows this device's files
  const files = useMemo(
    () => allFiles.filter((f) => shown(f) && (side === 'phone' || f.peer === peer)),
    [allFiles, side, peer],
  );
  const pick = useCallback(
    (lead?: string) =>
      void pickAndSend(ex, side === 'pc' ? peer : '').then((l) =>
        setLines(lead ? [lead, ...l] : l),
      ),
    [ex, side, peer, setLines],
  );
  const onProblem = useCallback((line: string | null) => setLines(line ? [line] : []), [setLines]);

  // PC: the outcome of a drop the shell queued
  useEffect(
    () =>
      ex.onDropped((o) => {
        const problem = pickProblem(o.error);
        const folders = droppedFolders.current;
        droppedFolders.current = 0;
        setLines(
          problem
            ? [problem]
            : queuedLines(o.queued, { to: side === 'pc' ? 'phone' : 'pc', folders }),
        );
        void refreshFiles(ex);
      }),
    [ex, setLines, side],
  );

  const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');
  function onDragOver(e: DragEvent) {
    if (side !== 'pc' || !hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    // the shell checks at the drop that no phone took over mouse and keyboard since now
    if (!dragging) dragTicket.current = ex.dragStarted();
    setDragging(true);
  }
  function onDrop(e: DragEvent) {
    if (side !== 'pc' || !hasFiles(e)) return;
    e.preventDefault();
    setDragging(false);
    const dropped = Array.from(e.dataTransfer.files);
    // a folder comes as an entry that is a directory: it cannot go, the line says how it can
    droppedFolders.current = Array.from(e.dataTransfer.items ?? []).filter(
      (i) => i.kind === 'file' && i.webkitGetAsEntry?.()?.isDirectory,
    ).length;
    // WebView2 hands the files to the shell (never a path here) once the drag's ticket is
    // stored; elsewhere: the dialog
    void (dragTicket.current ?? Promise.resolve()).then(() => {
      dragTicket.current = null;
      if (!ex.dropFiles(peer, dropped)) pick();
    });
  }

  const streaming = files.some((f) => f.direction === 'in' && f.state === 'receiving');
  const grouped = askingOf(files).length > 1;

  // cards and files by time, newest at the bottom
  const entries = useMemo(() => {
    const list: ({ at: number; row: Stored } | { at: number; file: (typeof files)[number] })[] = [];
    for (const r of rows ?? []) list.push({ at: r.createdAt, row: r });
    for (const f of files) list.push({ at: f.at, file: f });
    return list.sort((a, b) => a.at - b.at);
  }, [rows, files]);
  const visible = useMemo(
    () =>
      filter === 'all'
        ? entries
        : entries.filter((e) =>
            'file' in e
              ? filter === 'files'
              : filter === 'links'
                ? e.row.kind === 'link'
                : filter === 'notes' && e.row.kind !== 'link',
          ),
    [entries, filter],
  );

  // what is on screen is seen: the widget's „neu“ clears (not for cards the filter hides)
  useEffect(() => {
    for (const e of visible)
      if ('row' in e && e.row.unseen) void itemRepo.update(e.row.id, { unseen: false });
  }, [visible]);

  async function send() {
    if (!text.trim() || sending) return;
    setProblem(null);
    setSending(true);
    try {
      // the same card other modules lay (package 3): on the PC it is queued now; on the phone it goes into the
      // open session (or waits)
      const sent = text;
      const outcome = await sendRequested(ex, { body: sent, peer });
      // what was typed meanwhile stays
      if (outcome === 'queued') {
        setText((now) => (now === sent ? '' : now));
        // what was just sent shows, whatever kind was filtered
        setFilter('all');
      } else
        setProblem(outcome === 'too-long' ? tExchange.compose.tooLong : tExchange.compose.failed);
    } finally {
      setSending(false);
    }
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (side === 'pc' && e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void send();
    }
  }

  const f = tExchange.filter;
  return (
    <div
      className={`${styles.drop} ${dragging ? styles.dragging : ''}`}
      onDragOver={onDragOver}
      onDragLeave={(e) => {
        // leaving for a child is no leave
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={onDrop}
      data-testid="exchange-drop"
      data-tidy={tidy ? '' : undefined}
    >
      {stage?.({ dragging, pick: () => pick() })}
      {rows && entries.length === 0 ? (
        <EmptyState
          title={tExchange.empty}
          motif={<Icon name={side === 'pc' ? 'smartphone' : 'monitor'} size={48} />}
        >
          <KindTiles />
        </EmptyState>
      ) : null}
      {rows && entries.length > 0 ? (
        <div className={styles.filterBar}>
          <Segmented<KindFilter>
            label={f.label}
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: f.all },
              { value: 'links', label: f.links },
              { value: 'files', label: f.files },
              { value: 'notes', label: f.notes },
            ]}
          />
        </div>
      ) : null}
      {rows && entries.length > 0 && visible.length === 0 ? (
        <p className={styles.note}>{f.none}</p>
      ) : null}
      {/* only once the cards are there: an empty log that fills up would read them all aloud; a new filter mounts a
          fresh log already filled, so its cards are not read out as new */}
      {rows ? (
        <div key={`${peer}:${filter}`} role="log" aria-relevant="additions">
          <ul className={styles.list}>
            {visible.map((e) =>
              'row' in e ? (
                <Card key={e.row.id} row={e.row} side={side} />
              ) : (
                <FileCard
                  key={e.file.token}
                  ex={ex}
                  file={e.file}
                  side={side}
                  streaming={streaming}
                  grouped={grouped}
                  onProblem={onProblem}
                  onPick={pick}
                />
              ),
            )}
          </ul>
        </div>
      ) : null}
      <AskingBar ex={ex} files={files} onProblem={onProblem} />
      {lines.length > 0 ? (
        <p role="status" className={styles.note} data-testid="exchange-file-note">
          {lines.join(' ')}
        </p>
      ) : null}
      {rows && rows.length > 0 ? <p className={styles.footer}>{tExchange.footer}</p> : null}
      <div className={styles.compose}>
        {side === 'phone' ? (
          <IconButton label={tExchange.files.pickName} onClick={() => pick()}>
            <Icon name="paperclip" />
          </IconButton>
        ) : null}
        {side === 'phone' ? <ClipSend ex={ex} /> : null}
        <div className={styles.composeField}>
          <TextArea
            label={tExchange.compose.label}
            labelHidden
            placeholder={tExchange.compose.placeholder}
            value={text}
            rows={1}
            onChange={(e) => {
              setText(e.target.value);
              if (problem) setProblem(null);
            }}
            onKeyDown={onKey}
          />
        </div>
        <Button variant="primary" disabled={!text.trim() || sending} onClick={() => void send()}>
          {tExchange.compose.send}
        </Button>
      </div>
      {side === 'phone' ? <SpaceLine ex={ex} files={files} /> : null}
      {problem ? (
        <p role="status" className={styles.note}>
          {problem}
        </p>
      ) : null}
    </div>
  );
}

/** A copied clipboard card is cleared after this (unless something else was copied meanwhile). */
const CLIP_CLEAR_MS = 60_000;

function stateLine(row: Stored, side: 'pc' | 'phone'): string | null {
  switch (row.state) {
    case 'waiting':
      return side === 'pc' ? tExchange.state.waitingPc : tExchange.state.waitingPhone;
    case 'sent':
      return side === 'pc' ? tExchange.state.waitingPc : tExchange.state.sent;
    case 'delivered':
      return tExchange.state.delivered;
    case 'full':
      return side === 'pc' ? tExchange.state.fullPhone : tExchange.state.fullPc;
    case 'rejected':
      return tExchange.state.rejected;
    default:
      return null;
  }
}

/**
 * „Als ToDo“ / „Als Notiz“ / „In die Merkliste“ on a received card (package 3, X1): through the quick-capture
 * targets (no module is imported); the capture toast carries the undo. The first line is the title; a note keeps the
 * whole text; a link goes to the Merkliste with its address (the host names it).
 */
async function keepAs(
  type: 'todo' | 'note' | 'bookmark',
  body: string,
  url?: string,
): Promise<void> {
  const first =
    body
      .split('\n')
      .map((l) => l.trim())
      .find(Boolean) ?? '';
  const title = first.length > 120 ? `${first.slice(0, 119)}…` : first;
  try {
    void announceSaved(
      await saveCapture(
        type,
        type === 'bookmark'
          ? url
            ? { title: '', url }
            : { title }
          : // a ToDo keeps a longer text as its note, a note the whole text
            type === 'note' || body.trim() !== first
            ? { title, note: body }
            : { title },
      ),
    );
  } catch {
    useUiStore.getState().toast(tExchange.send.saveFailed);
  }
}

/** The plate of a card: a link shows its site's initial, a clipboard card its icon; a note is a bubble without. */
function CardPlate({ row }: { row: Stored }) {
  if (row.kind === 'link') return <LeadPlate name={hostOf(row.body).replace(/^www\./, '')} />;
  if (row.kind === 'clip') return <LeadPlate icon="clipboard" />;
  return null;
}

function Card({ row, side }: { row: Stored; side: 'pc' | 'phone' }) {
  const states = useModuleStates();
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 3000);
    return () => clearTimeout(timer);
  }, [copied]);
  const time = useMemo(() => {
    const at = new Date(row.createdAt);
    // cards stay 30 days: one from an earlier day says which
    const sameDay = at.toDateString() === new Date(now()).toDateString();
    return dateTimeFormat(
      sameDay
        ? { hour: '2-digit', minute: '2-digit' }
        : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' },
    ).format(at);
  }, [row.createdAt]);
  const from =
    row.direction === 'out'
      ? tExchange.from.you
      : side === 'pc'
        ? tExchange.from.phone
        : tExchange.from.pc;
  const state = row.direction === 'out' ? stateLine(row, side) : null;
  // a received text can be kept as a ToDo, a note or in the Merkliste (package 3, X1); a received link in the
  // Merkliste. Named by their first words for screen readers. The clipboard of the phone only gets „Kopieren“
  // (package 4): it is the user's paste, not a note.
  const incoming = row.direction === 'in';
  const keepable = incoming && row.kind === 'text';
  // a Merkliste entry has a title only: a note goes there whole only when it is one short line
  const short = row.body.trim().length <= 120 && !row.body.trim().includes('\n');
  const bookmarkable =
    incoming && ((row.kind === 'text' && short) || openable(row)) && !!states?.bookmarks;
  const lead =
    row.kind === 'link' ? hostOf(row.body) : row.body.trim().split(/\s+/).slice(0, 4).join(' ');
  const link = row.kind === 'link';
  const path = link ? row.body.replace(/^https?:\/\/[^/]+/i, '') : '';

  function copy() {
    const board = getPlatform().clipboard;
    // a phone's clipboard may hold what its app marked confidential (package 4): copied as a secret (NS8: not
    // in the clipboard history, cleared after a while), never as plain text
    void (
      row.kind === 'clip'
        ? board.writeSensitive(row.body, CLIP_CLEAR_MS)
        : board.writeText(row.body)
    )
      .then(() => setCopied('yes'))
      .catch(() => setCopied('no'));
  }

  // the one next step as words; the rest as icons (P4)
  const main = openable(row) ? (
    <Button
      variant="secondary"
      size="sm"
      onClick={() => void getPlatform().app.openUrl(row.body)}
      aria-label={`${tExchange.actions.open}: ${hostOf(row.body)}`}
    >
      <Icon name="external" size={16} />
      {tExchange.actions.open}
    </Button>
  ) : (
    <Button variant="secondary" size="sm" onClick={copy}>
      <Icon name="copy" size={16} />
      {tExchange.actions.copy}
    </Button>
  );

  return (
    <li
      className={`${styles.card} ${row.direction === 'out' ? styles.out : styles.in}`}
      data-kind={row.kind}
    >
      <div className={styles.cardMain}>
        <CardPlate row={row} />
        <div className={styles.cardBody}>
          <span className={styles.meta}>
            {from} · {tExchange.kind[row.kind]} · {time}
          </span>
          {link ? (
            <>
              <span className={styles.host}>{hostOf(row.body)}</span>
              {path && path !== '/' ? <span className={styles.link}>{path}</span> : null}
              <span className={styles.srOnly}>{row.body}</span>
            </>
          ) : (
            <p className={styles.body}>{row.body}</p>
          )}
          {state ? (
            <span className={styles.stateLine} data-state={row.state}>
              {row.state === 'delivered' ? <Icon name="check" size={14} /> : null}
              {state}
            </span>
          ) : null}
        </div>
      </div>
      <div className={styles.actions}>
        {main}
        {openable(row) ? (
          <IconButton label={tExchange.actions.copy} onClick={copy}>
            <Icon name="copy" />
          </IconButton>
        ) : null}
        {keepable && states?.todos ? (
          <IconButton
            label={`${tExchange.send.asTodo}: ${lead}`}
            onClick={() => void keepAs('todo', row.body)}
          >
            <Icon name="checklist" />
          </IconButton>
        ) : null}
        {keepable && states?.notes ? (
          <IconButton
            label={`${tExchange.send.asNote}: ${lead}`}
            onClick={() => void keepAs('note', row.body)}
          >
            <Icon name="note" />
          </IconButton>
        ) : null}
        {bookmarkable ? (
          <IconButton
            label={`${tExchange.send.toBookmarks}: ${lead}`}
            onClick={() => void keepAs('bookmark', row.body, link ? row.body : undefined)}
          >
            <Icon name="bookmark" />
          </IconButton>
        ) : null}
        <IconButton
          label={tExchange.actions.remove}
          onClick={() => void deleteWithUndo(() => itemRepo.remove(row.id))}
        >
          <Icon name="trash" />
        </IconButton>
        <span role="status" className={styles.copied}>
          {copied === 'yes'
            ? row.kind === 'clip'
              ? tExchange.actions.copiedMinute
              : tExchange.actions.copied
            : copied === 'no'
              ? tExchange.actions.copyFailed
              : null}
        </span>
      </div>
    </li>
  );
}
