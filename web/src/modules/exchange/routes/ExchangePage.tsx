import { useLiveQuery } from 'dexie-react-hooks';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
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
  PageAction,
  PageHeader,
  SelectField,
  TextArea,
} from '@/ui';
import { hostOf, openable, PHONE_PEER } from '../logic';
import { now } from '@/core/time/now';
import { itemRepo } from '../repo';
import { refreshFiles, refreshPc, sendRequested } from '../services';
import { useExchangeView } from '../state';
import { pickProblem, shown } from '../files';
import { AskingBar, FileCard, FolderLine, askingOf, pickAndSend } from './FileCards';
import { ClipSend, SpaceLine } from './ClipSend';
import styles from '../exchange.module.css';

type Stored = NonNullable<Awaited<ReturnType<typeof itemRepo.get>>>;

/**
 * Device exchange: one conversation with a paired device (cards, newest at the bottom), a field
 * to send a note or a link. No read receipts, no typing indicator, no counters in the head.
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
          <EmptyState title={t.exchange.unsupported} />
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
          short={t.exchange.files.pick}
          plusName={t.exchange.files.pickName}
          variant="secondary"
          testId="exchange-pick"
          onClick={() => void pickAndSend(ex, peer).then(onLines)}
        >
          <Icon name="plus" size={18} />
          {t.exchange.files.pick}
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
  const head = (peer: string | null) => <Head ex={ex} peer={peer} onLines={setLines} />;

  if (!pc) return head(null);
  if (!pc.running) {
    return (
      <>
        {head(null)}
        <EmptyState title={t.exchange.pc.hubOff}>
          <Link to={settingsPath('sync', 'sync')}>{t.exchange.pc.hubOn}</Link>
        </EmptyState>
      </>
    );
  }
  if (pc.devices.length === 0) {
    return (
      <>
        {head(null)}
        <EmptyState title={t.exchange.pc.notPaired}>
          <Link to={settingsPath('sync', 'sync')}>{t.exchange.pc.pair}</Link>
        </EmptyState>
      </>
    );
  }
  if (!pc.enabled || !device)
    return (
      <>
        {head(null)}
        <Setup ex={ex} devices={pc.devices} enabled={pc.enabled} />
      </>
    );
  return (
    <>
      {head(device.id)}
      {granted.length > 1 ? (
        <SelectField
          label={t.exchange.pc.device}
          value={device.id}
          onChange={(e) => setChosen(e.target.value)}
        >
          {granted.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name || t.exchange.peer.phone}
            </option>
          ))}
        </SelectField>
      ) : null}
      <ul className={styles.devices}>
        {pc.devices.map((d) => (
          <DeviceLine key={d.id} ex={ex} device={d} />
        ))}
      </ul>
      <FolderLine ex={ex} />
      {/* a fresh history per device: no cards of the last one read out as new */}
      <Conversation
        key={device.id}
        ex={ex}
        peer={device.id}
        side="pc"
        lines={lines}
        setLines={setLines}
      />
    </>
  );
}

/** First run at the PC: which devices may exchange. Preselected only when exactly one is paired. */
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
    <section aria-labelledby="exchange-setup">
      <h2 id="exchange-setup">{t.exchange.pc.setupTitle}</h2>
      <p>{t.exchange.pc.setupLead}</p>
      <ul className={styles.devices}>
        {devices.map((d) => (
          <li key={d.id}>
            <Checkbox
              label={d.name || t.exchange.peer.phone}
              description={
                d.lastSeen
                  ? t.exchange.pc.lastSeen(fmt.format(new Date(d.lastSeen * 1000)))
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
      <p className={styles.note}>{t.exchange.pc.setupHint}</p>
      <Button
        variant="primary"
        disabled={busy || picked.length === 0}
        onClick={() => void turnOn()}
      >
        {t.exchange.pc.setupButton}
      </Button>
      {problem ? (
        <p role="status" className={styles.note}>
          {problem}
        </p>
      ) : null}
    </section>
  );
}

/** Why widening failed, as a calm line. */
function widenProblem(e: unknown): string {
  const code = e instanceof Error ? e.message : '';
  return code === 'cancelled'
    ? t.exchange.pc.cancelled
    : code === 'busy-controlled'
      ? t.exchange.pc.busyControlled
      : t.exchange.pc.failed;
}

/**
 * One paired device at the PC: its state and the one thing to do with it. Switching on and
 * resuming widen what it may do, so the shell asks in a native dialog; pausing never asks.
 */
function DeviceLine({ ex, device }: { ex: ExchangeService; device: ExchangeDevice }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const name = device.name || t.exchange.peer.phone;
  const state = !device.on
    ? t.exchange.pc.deviceOff
    : device.paused
      ? t.exchange.pc.paused
      : device.connected
        ? t.exchange.reach.connected
        : t.exchange.reach.away;
  const [label, on, paused] = !device.on
    ? [t.exchange.pc.enable, true, false]
    : device.paused
      ? [t.exchange.pc.resume, true, false]
      : [t.exchange.pc.pause, true, true];

  function act() {
    setBusy(true);
    setProblem(null);
    void ex
      .setDevice(device.id, on, paused)
      .then(() => refreshPc(ex))
      .catch((e: unknown) => setProblem(widenProblem(e)))
      .finally(() => setBusy(false));
  }

  return (
    <li className={styles.device}>
      <span className={styles.note}>
        {name} · {state}
        <span role="status">{problem ? ` ${problem}` : null}</span>
      </span>
      <Button variant="secondary" disabled={busy} onClick={act}>
        {label}
      </Button>
    </li>
  );
}

function PhoneView({ ex }: { ex: ExchangeService }) {
  const { problem, minutes } = useExchangeView();
  const [lines, setLines] = useState<string[]>([]);
  if (problem === 'notPaired') {
    return (
      <>
        <PageHeader title={t.exchange.meta.name} />
        <EmptyState title={t.exchange.phone.notPaired}>
          <Link to={settingsPath('sync', 'sync')}>{t.exchange.phone.pair}</Link>
        </EmptyState>
      </>
    );
  }
  const line =
    problem === 'exchangeOff'
      ? t.exchange.phone.exchangeOff
      : problem === 'notGranted'
        ? t.exchange.phone.notGranted
        : problem === 'paused'
          ? t.exchange.phone.paused
          : problem === 'limit'
            ? t.exchange.phone.limit(minutes ?? 60)
            : null;
  return (
    <>
      <Head ex={ex} peer="" onLines={setLines} />
      {line ? (
        <p className={styles.note} role="status">
          {line}
        </p>
      ) : null}
      <Conversation ex={ex} peer={PHONE_PEER} side="phone" lines={lines} setLines={setLines} />
    </>
  );
}

function Conversation({
  ex,
  peer,
  side,
  lines,
  setLines,
}: {
  ex: ExchangeService;
  peer: string;
  side: 'pc' | 'phone';
  /** What a pick or drop could not send, and file problems (calm lines). */
  lines: string[];
  setLines: (lines: string[]) => void;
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

  // what is on screen is seen: the widget's „neu“ clears
  useEffect(() => {
    for (const r of rows ?? []) if (r.unseen) void itemRepo.update(r.id, { unseen: false });
  }, [rows]);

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
      if (outcome === 'queued') setText((now) => (now === sent ? '' : now));
      else
        setProblem(outcome === 'too-long' ? t.exchange.compose.tooLong : t.exchange.compose.failed);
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
    >
      {dragging ? (
        <p className={styles.dropHint} aria-hidden="true">
          {t.exchange.files.dropHere}
        </p>
      ) : null}
      {rows && entries.length === 0 ? <EmptyState title={t.exchange.empty} /> : null}
      {/* only once the cards are there: an empty log that fills up would read them all aloud */}
      {rows ? (
        <div key={peer} role="log" aria-relevant="additions">
          <ul className={styles.list}>
            {entries.map((e) =>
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
      {rows && rows.length > 0 ? <p className={styles.footer}>{t.exchange.footer}</p> : null}
      <div className={styles.compose}>
        <div className={styles.composeField}>
          <TextArea
            label={t.exchange.compose.label}
            placeholder={t.exchange.compose.placeholder}
            value={text}
            rows={2}
            onChange={(e) => {
              setText(e.target.value);
              if (problem) setProblem(null);
            }}
            onKeyDown={onKey}
          />
        </div>
        <Button variant="primary" disabled={!text.trim() || sending} onClick={() => void send()}>
          {t.exchange.compose.send}
        </Button>
      </div>
      {side === 'phone' ? <ClipSend ex={ex} /> : null}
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
      return side === 'pc' ? t.exchange.state.waitingPc : t.exchange.state.waitingPhone;
    case 'sent':
      return side === 'pc' ? t.exchange.state.waitingPc : t.exchange.state.sent;
    case 'delivered':
      return t.exchange.state.delivered;
    case 'full':
      return side === 'pc' ? t.exchange.state.fullPhone : t.exchange.state.fullPc;
    case 'rejected':
      return t.exchange.state.rejected;
    default:
      return null;
  }
}

/**
 * „Als ToDo“ / „Als Notiz“ on a text card (package 3): through the quick-capture targets (no module is imported);
 * the capture toast carries the undo. The first line is the title; a note keeps the whole text.
 */
async function keepAs(type: 'todo' | 'note', body: string): Promise<void> {
  const first =
    body
      .split('\n')
      .map((l) => l.trim())
      .find(Boolean) ?? '';
  const title = first.length > 120 ? `${first.slice(0, 119)}…` : first;
  try {
    void announceSaved(
      // a ToDo keeps a longer text as its note, a note the whole text
      await saveCapture(
        type,
        type === 'note' || body.trim() !== first ? { title, note: body } : { title },
      ),
    );
  } catch {
    useUiStore.getState().toast(t.exchange.send.saveFailed);
  }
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
      ? t.exchange.from.you
      : side === 'pc'
        ? t.exchange.from.phone
        : t.exchange.from.pc;
  const state = row.direction === 'out' ? stateLine(row, side) : null;
  // a received text can be kept as a ToDo or a note (package 3); named by its first words for screen readers. The
  // clipboard of the phone only gets „Kopieren“ (package 4): it is the user's paste, not a note.
  const keepable = row.direction === 'in' && row.kind === 'text';
  const lead = row.body.trim().split(/\s+/).slice(0, 4).join(' ');
  return (
    <li className={`${styles.card} ${row.direction === 'out' ? styles.out : styles.in}`}>
      <span className={styles.meta}>
        {from} · {t.exchange.kind[row.kind]} · {time}
      </span>
      {row.kind === 'link' ? (
        <>
          <span className={styles.host}>{hostOf(row.body)}</span>
          <span className={styles.link}>{row.body}</span>
        </>
      ) : (
        <p className={styles.body}>{row.body}</p>
      )}
      {state ? <span className={styles.meta}>{state}</span> : null}
      <div className={styles.actions}>
        {openable(row) ? (
          <Button
            variant="secondary"
            onClick={() => void getPlatform().app.openUrl(row.body)}
            aria-label={`${t.exchange.actions.open}: ${hostOf(row.body)}`}
          >
            {t.exchange.actions.open}
          </Button>
        ) : null}
        <Button
          variant="secondary"
          onClick={() => {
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
          }}
        >
          {copied === 'yes'
            ? row.kind === 'clip'
              ? t.exchange.actions.copiedMinute
              : t.exchange.actions.copied
            : copied === 'no'
              ? t.exchange.actions.copyFailed
              : t.exchange.actions.copy}
        </Button>
        {keepable && states?.todos ? (
          <Button
            variant="secondary"
            aria-label={`${t.exchange.send.asTodo}: ${lead}`}
            onClick={() => void keepAs('todo', row.body)}
          >
            {t.exchange.send.asTodo}
          </Button>
        ) : null}
        {keepable && states?.notes ? (
          <Button
            variant="secondary"
            aria-label={`${t.exchange.send.asNote}: ${lead}`}
            onClick={() => void keepAs('note', row.body)}
          >
            {t.exchange.send.asNote}
          </Button>
        ) : null}
        <IconButton
          label={t.exchange.actions.remove}
          onClick={() => void deleteWithUndo(() => itemRepo.remove(row.id))}
        >
          <Icon name="trash" />
        </IconButton>
      </div>
    </li>
  );
}
