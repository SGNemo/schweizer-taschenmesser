import { bus } from '@/core/events';
import { setDeviceTargets } from '@/core/exchange/send';
import { loadStoredModuleState } from '@/core/modules/activation';
import { getPlatform } from '@/core/platform';
import type {
  ExchangeEvent,
  ExchangeFile,
  ExchangeService,
  ExchangeSession,
} from '@/core/platform/types';
import {
  HISTORY_PER_DEVICE,
  UNDO_KEEP_MS,
  bodyOf,
  expired,
  fits,
  kindOf,
  newItemId,
  PHONE_PEER,
  problemOf,
} from './logic';
import { now } from '@/core/time/now';
import { itemRepo } from './repo';
import { useExchangeView } from './state';
import { pruneAnswered } from './files';
import { noteArrival } from './notice';

/**
 * The module's background work, started with the app (`contributions.services`):
 * * every device: cards older than 30 days and removed cards past the undo window are deleted for
 *   good (at start and every hour);
 * * the PC: received items and the devices' answers are taken over from the shell (when it says
 *   something changed, and every few seconds) – stored first, then confirmed;
 * * the phone: one session with the PC while the app is in front (opened at start, when the app
 *   comes back, every minute while there is none; pinged every 50 s), waiting cards go out on it.
 * Nothing of it reaches the assistant, the search or a log.
 */
const STATUS_EVERY_MS = 5_000;
const RETRY_EVERY_MS = 60_000;
const PING_EVERY_MS = 50_000;
const SWEEP_EVERY_MS = 60 * 60 * 1000;

/** Errors that sending the same item again can never fix: the card says „Kam nicht an.“ */
const FINAL = new Set(['bad-item', 'bad-id', 'bad-kind', 'bad-peer', 'not-found']);

let session: ExchangeSession | null = null;
let opening = false;
/** The phone's service runs; a session that opens after it stopped is closed at once. */
let running = false;
/** One opened session and whether its own `closed` event came; events of an older one are ignored. */
interface Life {
  closed: boolean;
  session: ExchangeSession | null;
}
let pulling: Promise<void> = Promise.resolve();

/** PC: incoming files this run has seen (`null` until the first list: what is there at start is not new). */
let seenIn: Set<string> | null = null;

/** The exchange page is in front: what arrives is in view, no notification (package 4). */
function pageInView(): boolean {
  if (typeof document === 'undefined') return false;
  return document.visibilityState === 'visible' && location.pathname.startsWith('/exchange');
}

/** PC (package 4): new arrivals go into the notification's burst (counts only; off unless switched on). */
function arrived(ex: ExchangeService, got: { items: number; files: number; asking: number }): void {
  if (ex.side !== 'pc' || got.items + got.files === 0 || pageInView()) return;
  void noteArrival(got, now()).catch(() => undefined);
}

/** PC: incoming files not seen before, for the notification. */
function newFiles(ex: ExchangeService, files: readonly ExchangeFile[]): void {
  if (ex.side !== 'pc') return;
  const incoming = files.filter((f) => f.direction === 'in' && f.state !== 'withdrawn');
  if (seenIn === null) {
    seenIn = new Set(incoming.map((f) => f.token));
    return;
  }
  const seen = seenIn;
  const fresh = incoming.filter((f) => !seen.has(f.token));
  for (const f of fresh) seen.add(f.token);
  arrived(ex, {
    items: 0,
    files: fresh.length,
    asking: fresh.filter((f) => f.state === 'asking').length,
  });
}

/**
 * The files either way, read again from the shell (package 2c). Many notes in a row (progress at
 * most four times a second per file) are read once per 200 ms.
 */
export async function refreshFiles(ex: ExchangeService): Promise<void> {
  try {
    const files = await ex.files();
    pruneAnswered(files);
    newFiles(ex, files);
    useExchangeView.setState({ files });
  } catch {
    // the shell's list stays as it was; the next note reads it again
  }
}

let filesTimer: ReturnType<typeof setTimeout> | null = null;
function filesSoon(ex: ExchangeService): void {
  if (filesTimer) return;
  filesTimer = setTimeout(() => {
    filesTimer = null;
    void refreshFiles(ex);
  }, 200);
}

/**
 * Takes received items and answers over into the history (stored, then confirmed). One run at a
 * time: the shell hands out the same items until they are confirmed, so two runs side by side
 * would both store them.
 */
export function pull(ex: ExchangeService): Promise<void> {
  return serial(() => pullOnce(ex));
}

/** One queue for everything that reads a card's state and writes it back. */
function serial(work: () => Promise<void>): Promise<void> {
  const run = pulling.then(work);
  pulling = run.catch(() => undefined);
  return run;
}

async function pullOnce(ex: ExchangeService): Promise<void> {
  const { items, answers } = await ex.take();
  const keep: { peer: string; id: string }[] = [];
  let fresh = 0;
  for (const item of items) {
    // removed cards count too: a confirm that did not land must not bring one back
    const known = await itemRepo.table
      .filter((r) => r.itemId === item.id && r.peer === item.peer)
      .first();
    if (!known) {
      await itemRepo.create({
        peer: item.peer,
        itemId: item.id,
        direction: 'in',
        kind: item.kind,
        body: item.body,
        state: 'received',
        unseen: true,
      });
      fresh++;
    }
    keep.push({ peer: item.peer, id: item.id });
  }
  arrived(ex, { items: fresh, files: 0, asking: 0 });
  for (const a of answers) await answered(a.id, a.state, a.peer);
  if (keep.length || answers.length) {
    await ex.confirm(
      keep,
      answers.map((a) => ({ peer: a.peer, id: a.id })),
    );
  }
}

async function answered(
  itemId: string,
  state: 'delivered' | 'full' | 'rejected',
  peer?: string,
): Promise<void> {
  const row = await itemRepo
    .active()
    .filter((r) => r.itemId === itemId && r.direction === 'out' && (!peer || r.peer === peer))
    .first();
  if (row && row.state !== state) await itemRepo.update(row.id, { state });
}

/**
 * `waiting` → `sent` only: an answer that came in meanwhile is never stepped back. Runs in the same
 * queue as taking answers over, so no answer lands between the check and the write.
 */
function markSent(rowId: string): Promise<void> {
  return serial(async () => {
    const row = await itemRepo.get(rowId);
    if (row?.state === 'waiting') await itemRepo.update(rowId, { state: 'sent' });
  });
}

/**
 * Sends a card that waits; on the PC it is queued, on the phone it goes into the open session. An
 * error the shell will always give for this item marks it `rejected`; any other leaves it waiting
 * for the next try.
 */
export async function deliver(ex: ExchangeService, rowId: string): Promise<void> {
  const row = await itemRepo.get(rowId);
  if (!row || row.direction !== 'out' || row.deletedAt) return;
  const item = { id: row.itemId, kind: row.kind, body: row.body };
  try {
    if (ex.side === 'pc') await ex.send(row.peer, item);
    else if (session) await session.send(item);
    else return; // stays `waiting`; it goes out with the next session
  } catch (e) {
    if (e instanceof Error && FINAL.has(e.message)) {
      await serial(async () => {
        const current = await itemRepo.get(row.id);
        if (current && ['waiting', 'sent', 'full'].includes(current.state))
          await itemRepo.update(row.id, { state: 'rejected' });
      });
    }
    throw e;
  }
  await markSent(row.id);
}

/**
 * Cards that did not get a final answer yet go out (again): the phone's on a fresh session
 * (`sent` and `full` too: the PC stores an id once), the PC's `waiting` ones on its tick.
 */
async function resend(ex: ExchangeService, states: readonly string[]): Promise<void> {
  const open = await itemRepo
    .active()
    .filter((r) => r.direction === 'out' && states.includes(r.state))
    .toArray();
  for (const r of open) await deliver(ex, r.id).catch(() => undefined);
}

function onPhoneEvent(ex: ExchangeService, e: ExchangeEvent, life: Life): void {
  if (e.type === 'received') void pull(ex).catch(() => undefined);
  else if (e.type === 'answer') void serial(() => answered(e.id, e.state)).catch(() => undefined);
  // a file's state or progress (also after `closed`: its last state comes as the session ends)
  else if (e.type === 'file') filesSoon(ex);
  else {
    life.closed = true;
    // once after the end: what paused or went back into the queue
    void refreshFiles(ex);
    // an older session's end (it was replaced or dropped) says nothing about the current one
    if (life.session !== null && life.session !== session) return;
    session = null;
    const p = problemOf(e.reason, e.minutes);
    useExchangeView.setState({
      open: false,
      problem: p?.problem ?? 'unreachable',
      minutes: p?.minutes ?? null,
    });
  }
}

/** Ends the current session from this side (background, a dead ping, the module going off). */
function drop(): void {
  const current = session;
  session = null;
  void current?.close().catch(() => undefined);
  useExchangeView.setState({ open: false });
}

export async function connect(ex: ExchangeService): Promise<void> {
  if (!running || session || opening || document.visibilityState !== 'visible') return;
  opening = true;
  const life: Life = { closed: false, session: null };
  try {
    const opened = await ex.open((e) => onPhoneEvent(ex, e, life));
    // closed already, the module went off, or the app went to the background while it connected
    if (life.closed || !running || document.visibilityState !== 'visible') {
      void opened.close().catch(() => undefined);
      return;
    }
    life.session = opened;
    session = opened;
    useExchangeView.setState({ open: true, problem: null, minutes: null });
  } catch (e) {
    session = null;
    // stopped meanwhile: nothing to say any more
    if (!running) return;
    const p = problemOf(e instanceof Error ? e.message : null);
    useExchangeView.setState({
      open: false,
      problem: p?.problem ?? 'unreachable',
      minutes: p?.minutes ?? null,
    });
  } finally {
    opening = false;
  }
  // a failure taking things over is not a failed session: it stays, the next event tries again
  if (session && running) {
    await pull(ex).catch(() => undefined);
    await resend(ex, ['waiting', 'sent', 'full']).catch(() => undefined);
  }
}

/**
 * Deletes for good: cards past the retention, and removed own cards once their undo is over
 * (removed received cards stay as markers until they expire, so a late resend cannot revive them).
 */
export async function sweep(at = now()): Promise<void> {
  const gone = await itemRepo.table
    .filter(
      (r) =>
        expired(r.createdAt, at) ||
        (r.direction === 'out' && r.deletedAt !== null && at - r.deletedAt > UNDO_KEEP_MS),
    )
    .primaryKeys();
  // E1: per device only the newest received cards (a paired device must not fill this one)
  const kept = new Map<string, number>();
  await itemRepo.table
    .orderBy('createdAt')
    .reverse()
    .each((r: { id: string; peer: string; direction: string; deletedAt: number | null }) => {
      // removed cards are markers against a late resend: they neither count nor go here.
      // Unread ones do count: otherwise a flood of unread cards would grow without end.
      if (r.direction !== 'in' || r.deletedAt !== null) return;
      const n = (kept.get(r.peer) ?? 0) + 1;
      kept.set(r.peer, n);
      if (n > HISTORY_PER_DEVICE) gone.push(r.id);
    });
  // in the state queue: no answer is written to a card that is being deleted
  if (gone.length) await serial(() => itemRepo.purge([...new Set(gone)]));
}

export async function refreshPc(ex: ExchangeService): Promise<void> {
  try {
    const pc = await ex.status();
    pruneAnswered(pc.files);
    newFiles(ex, pc.files);
    useExchangeView.setState({ pc, files: pc.files });
  } catch {
    useExchangeView.setState({ pc: null });
  }
}

/**
 * Where other modules may send to (package 3, `core/exchange/send.ts`): the PC's granted, unpaused phones
 * while the hub runs and the module is on at this PC; the phone's PC unless it is not paired.
 */
export function publishTargets(ex: ExchangeService): void {
  const v = useExchangeView.getState();
  if (ex.side === 'pc') {
    const pc = v.pc;
    const targets =
      pc?.running && pc.enabled
        ? pc.devices.filter((d) => d.on && !d.paused).map((d) => ({ id: d.id, name: d.name }))
        : [];
    setDeviceTargets('pc', targets);
  } else if (ex.side === 'phone') {
    // what the PC holds back is said after sending (never the usual „sobald du im Heimnetz bist“)
    const waiting =
      v.problem === 'exchangeOff' || v.problem === 'notGranted' || v.problem === 'paused'
        ? v.problem
        : null;
    setDeviceTargets(
      'phone',
      v.problem === 'notPaired' ? [] : [{ id: PHONE_PEER, name: '' }],
      waiting,
    );
  }
}

/**
 * One outgoing card from a text or a link – the page's field and other modules (`exchange.sendRequested`) both
 * lay it here – then sent (on the phone it waits for the session). Cut nothing: too long is said.
 */
export async function sendRequested(
  ex: ExchangeService,
  req: { body: string; peer?: string; clip?: true },
): Promise<'queued' | 'too-long' | 'failed'> {
  // the clipboard (package 4) stays a clipboard card: copy only at the other end, never opened as a link
  const kind = req.clip ? 'clip' : kindOf(req.body);
  const body = bodyOf(req.body, kind);
  if (!fits(body)) return 'too-long';
  let peer: string | undefined;
  if (ex.side === 'phone') peer = PHONE_PEER;
  else {
    // a named device must be granted (paused: the card waits there, as the page's field does); none named: the
    // first one that takes it now
    const granted = (useExchangeView.getState().pc?.devices ?? []).filter((d) => d.on);
    peer = req.peer
      ? granted.find((d) => d.id === req.peer)?.id
      : granted.find((d) => !d.paused)?.id;
  }
  if (!peer) return 'failed';
  try {
    const row = await itemRepo.create({
      peer,
      itemId: newItemId(),
      direction: 'out',
      kind,
      body,
      state: 'waiting',
      unseen: false,
    });
    await deliver(ex, row.id).catch(() => undefined);
    return 'queued';
  } catch {
    return 'failed';
  }
}

export default function start(): () => void {
  const ex = getPlatform().exchange;
  if (!ex.side) return () => undefined;
  void sweep().catch(() => undefined);
  const sweeper = setInterval(() => void sweep().catch(() => undefined), SWEEP_EVERY_MS);
  const stops: (() => void)[] = [
    () => clearInterval(sweeper),
    // package 3: other modules send through the bus, never by importing this one
    bus.on('exchange.sendRequested', async (req) => req.reply(await sendRequested(ex, req))),
    useExchangeView.subscribe(() => publishTargets(ex)),
    () => setDeviceTargets(null, []),
    () => {
      seenIn = null;
    },
    () => {
      if (filesTimer) clearTimeout(filesTimer);
      filesTimer = null;
    },
  ];
  publishTargets(ex);
  if (ex.side === 'pc') {
    const changed = () => {
      // one take at a time is enough: the next tick picks up what came meanwhile
      if (!taking) {
        taking = true;
        void pull(ex)
          .catch(() => undefined)
          .finally(() => (taking = false));
      }
      void refreshPc(ex);
      // queued while the hub was off or the outbox full: tried again (the shell keeps an id once)
      if (!resending) {
        resending = true;
        void resend(ex, ['waiting'])
          .catch(() => undefined)
          .finally(() => (resending = false));
      }
    };
    let resending = false;
    let taking = false;
    changed();
    stops.push(ex.onChanged(changed));
    // a state change comes with `exchange://changed` too (read above); progress alone reads the list
    stops.push(ex.onFile((_token, progress) => (progress ? filesSoon(ex) : undefined)));
    // the service stops when the module goes off (here or by sync) and when the app quits: only
    // the first switches the PC's exchange off, so phones hear `exchange-off` (narrowing, no dialog)
    stops.push(() => {
      void loadStoredModuleState('exchange')
        .then((state) => (state?.enabled === false ? ex.setEnabled(false) : undefined))
        .catch(() => undefined);
    });
    const timer = setInterval(changed, STATUS_EVERY_MS);
    stops.push(() => clearInterval(timer));
  } else {
    running = true;
    let catchingUp = false;
    void refreshFiles(ex);
    void connect(ex);
    const retry = setInterval(() => void connect(ex), RETRY_EVERY_MS);
    const ping = setInterval(() => {
      const current = session;
      current?.ping().catch(() => {
        // gone without a `closed` event: closed here, the next retry opens a fresh one
        if (session === current) drop();
      });
      // what failed to be taken over or sent while the session stayed open is tried again here
      if (current && !catchingUp) {
        catchingUp = true;
        void pull(ex)
          .catch(() => undefined)
          .then(() => resend(ex, ['waiting']))
          .catch(() => undefined)
          .finally(() => (catchingUp = false));
      }
    }, PING_EVERY_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void connect(ex);
      // in the background the app may be frozen: the session ends and opens again on return
      else if (session) drop();
    };
    document.addEventListener('visibilitychange', onVisible);
    stops.push(() => {
      clearInterval(retry);
      clearInterval(ping);
      document.removeEventListener('visibilitychange', onVisible);
      // the module went off (or the app quits): nothing more is taken in
      running = false;
      drop();
    });
  }
  return () => stops.forEach((s) => s());
}
