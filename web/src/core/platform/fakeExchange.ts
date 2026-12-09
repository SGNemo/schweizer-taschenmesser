import { DOCUMENT_MAX_BYTES } from '@/core/io/documentFile';
import type {
  ExchangeAnswer,
  ExchangeAnswerState,
  ExchangeDevice,
  ExchangeEvent,
  ExchangeFile,
  ExchangeFileState,
  ExchangeItem,
  ExchangeKind,
  ExchangeQueued,
  ExchangeService,
} from './types';

/** The demo phone of the fake PC and the demo PC of the fake phone (same id both ways). */
export const FAKE_PEER = 'ab'.repeat(32);

/** Hooks for e2e tests (E2E builds only), on `globalThis.__exchangeFake`. */
export interface FakeExchangeHooks {
  /** Something arrives from the other device. */
  arrive(kind: ExchangeKind, body: string): void;
  /** PC: the phone is (not) connected; queued items go out while it is and the grant allows. */
  setConnected(on: boolean): void;
  /** Answers an item that waits (PC: from the queue; phone: a sent one). */
  answer(id: string, state: ExchangeAnswerState): void;
  /** Phone: the next `open` fails with this code (`exchange-off`, `limit:12`, `network` …). */
  refuseOpen(code: string | null): void;
  /** Phone: the PC ends the open session. */
  closeSession(reason: string | null, minutes?: number | null): void;
  /**
   * A file comes in from the other device: it streams in four steps and lands under `name`
   * (`risk` from its extension, as the shell's allow-list does for the usual types). Over 100 MB
   * it asks first (`asking`, reason `large`). Returns its token.
   */
  fileArrives(name: string, size: number, reason?: 'large' | 'daily' | null): string;
  /** The token of the newest file (either way), for tests. */
  last(): string | undefined;
  /** How long each of the four steps of a transfer takes (default 150 ms). */
  setStepMs(ms: number): void;
  /** The names the next pick (dialog or picker) chooses; empty = the user cancels. */
  pickNext(names: string[]): void;
  /** What the page asked the shell to open, show, share or save (tokens, in order). */
  readonly calls: {
    open: string[];
    reveal: string[];
    share: string[];
    save: string[];
    read: string[];
  };
  /**
   * Phone (package 3): another app shares `n` files with Nemo (`Foto-1.jpg` …); the share page's
   * „An deinen PC senden“ queues them (`sendShared`). Names starting with `huge` are too large.
   */
  shareFiles(n: number, names?: string[]): void;
  /** Sets a file's state (a cut connection `paused`, a wrong hash `mismatch` …). */
  setFileState(token: string, state: ExchangeFileState, reason?: string | null): void;
  /**
   * Package 4: what the phone's clipboard holds for the next tap on „Zwischenablage senden“ (`null`: nothing);
   * `sensitive`: the source app marked it so.
   */
  setClipboard(text: string | null, sensitive?: boolean): void;
  /** Phone: the bytes its received files take (of 2 GB). */
  setUsed(bytes: number): void;
}

/** The fake phone's clipboard (E2E builds only; set through the hooks). */
let fakeClip: { text: string; sensitive: boolean } | null = null;

/** The clipboard as the fake phone reads it on a tap. */
export async function readFakeClipboard(): Promise<{ text: string; sensitive: boolean } | null> {
  return fakeClip ? { ...fakeClip } : null;
}

/** A 2×2 PNG: the fake's preview of every image. */
const PREVIEW =
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP4z8DAwMDAxMDAwMDAAAANHQEDK+mmyAAAAABJRU5ErkJggg==';

const IMAGE = /\.(jpe?g|png|gif|webp)$/i;

/** The allow-list of types Nemo may open (the shell's `name::risk`, enough for the fake). */
const PLAIN =
  /\.(jpe?g|png|gif|webp|heic|heif|avif|bmp|mp3|m4a|aac|ogg|opus|flac|wav|mp4|m4v|mov|mkv|webm|pdf|txt|md|csv|docx|xlsx|pptx|odt|ods|odp)$/i;

const hex = (n: number): string => n.toString(16).padStart(32, '0');

/** The same checks as the shell's `Item::new` (enough of them for the page's tests). */
function valid(kind: ExchangeKind, body: string): boolean {
  if (!body.trim() || body.length > 16_384) return false;
  if (kind === 'link') return /^https?:\/\/[^\s/@\\?#][^\s@\\]*$/i.test(body);
  return true;
}

/**
 * E2E builds only: device exchange without a network, close to the shell's behaviour. The PC has
 * one paired phone („Pixel 7“), off until switched on; it delivers only while the module is on,
 * the phone is granted, not paused and connected. The phone has its PC.
 */
export function createFakeExchange(side: 'pc' | 'phone'): ExchangeService {
  let counter = 1;
  let enabled = false;
  const device: ExchangeDevice = {
    id: FAKE_PEER,
    name: 'Pixel 7',
    lastSeen: Math.floor(Date.now() / 1000),
    on: false,
    paused: false,
    connected: true,
  };
  const inbox: ExchangeItem[] = [];
  const answers: ExchangeAnswer[] = [];
  const queued: { peer: string; id: string; state: 'queued' | 'full' }[] = [];
  const listeners = new Set<() => void>();
  let phoneEvents: ((e: ExchangeEvent) => void) | null = null;
  let refuse: string | null = null;
  const files: ExchangeFile[] = [];
  const fileListeners = new Set<(token: string, progress: boolean) => void>();
  const fileChanged = (token: string, progress: boolean) => {
    if (side === 'pc') {
      for (const l of fileListeners) l(token, progress);
      // as the shell: a state change also says `exchange://changed`
      if (!progress) for (const l of listeners) l();
    } else phoneEvents?.({ type: 'file', token, progress });
  };
  let stepMs = 150;
  /** Streams a file in four steps, then it is `done`. */
  const stream = (f: ExchangeFile) => {
    f.state = f.direction === 'in' ? 'receiving' : 'sending';
    fileChanged(f.token, false);
    for (let step = 1; step <= 4; step++) {
      setTimeout(() => {
        if (f.state !== 'receiving' && f.state !== 'sending') return;
        f.done = Math.round((f.size * step) / 4);
        if (step < 4) fileChanged(f.token, true);
        else {
          f.state = 'done';
          fileChanged(f.token, false);
        }
      }, stepMs * step);
    }
  };

  let nextPick: string[] = ['Bericht.pdf'];
  let used = 0;
  let shared: string[] = [];
  const calls = {
    open: [] as string[],
    reveal: [] as string[],
    read: [] as string[],
    share: [] as string[],
    save: [] as string[],
  };
  const dropListeners = new Set<(o: { queued: ExchangeQueued; error: string | null }) => void>();
  const outgoing = (name: string, size = 2_000_000): ExchangeFile => ({
    token: hex(4_000_000 + counter++),
    peer: FAKE_PEER,
    id: hex(5_000_000 + counter++),
    direction: 'out',
    name,
    size,
    mime: IMAGE.test(name) ? 'image/jpeg' : '',
    risk: PLAIN.test(name) ? 'plain' : 'other',
    state: 'queued',
    reason: null,
    done: 0,
    at: Date.now(),
  });
  /** The other device takes what is queued while it can (PC: granted and connected; phone: a session). */
  const sendQueued = () => {
    const can = side === 'pc' ? deliverable() : phoneEvents !== null;
    if (!can) return;
    for (const f of files) if (f.direction === 'out' && f.state === 'queued') stream(f);
  };
  const queueNames = (names: string[]): ExchangeQueued => {
    const tokens: string[] = [];
    let tooLarge = 0;
    for (const n of names) {
      if (n.startsWith('huge')) {
        tooLarge++;
        continue;
      }
      const f = outgoing(n);
      files.push(f);
      fileChanged(f.token, false);
      tokens.push(f.token);
    }
    sendQueued();
    return { tokens, tooLarge, unreadable: 0 };
  };
  const finished = (f: ExchangeFile) =>
    !['asking', 'receiving', 'sending', 'paused', 'queued', 'waiting'].includes(f.state);

  const changed = () => {
    if (side === 'pc') for (const l of listeners) l();
    else phoneEvents?.({ type: 'received' });
  };
  const deliverable = () => enabled && device.on && !device.paused && device.connected;
  const answerPc = (id: string, state: ExchangeAnswerState) => {
    const at = queued.findIndex((q) => q.id === id);
    if (at < 0) return;
    const q = queued[at]!;
    if (state === 'full') q.state = 'full';
    else queued.splice(at, 1);
    answers.push({ peer: q.peer, id, state });
    changed();
  };
  const timers = new Set<string>();
  const flush = () => {
    sendQueued();
    if (!deliverable()) return;
    for (const q of [...queued]) {
      if (q.state !== 'queued' || timers.has(q.id)) continue;
      timers.add(q.id);
      setTimeout(() => {
        timers.delete(q.id);
        // paused or gone meanwhile: it stays queued, as in the shell
        if (deliverable()) answerPc(q.id, 'delivered');
      }, 300);
    }
  };

  const hooks: FakeExchangeHooks = {
    arrive(kind, body) {
      inbox.push({ peer: FAKE_PEER, id: hex(1_000_000 + counter++), kind, body, at: Date.now() });
      changed();
    },
    setConnected(on) {
      device.connected = on;
      flush();
      sendQueued();
    },
    answer(id, state) {
      if (side === 'pc') answerPc(id, state);
      else phoneEvents?.({ type: 'answer', id, state });
    },
    refuseOpen(code) {
      refuse = code;
    },
    closeSession(reason, minutes = null) {
      const events = phoneEvents;
      phoneEvents = null;
      events?.({ type: 'closed', reason, minutes });
    },
    calls,
    last() {
      return files[files.length - 1]?.token;
    },
    setStepMs(ms) {
      stepMs = ms;
    },
    pickNext(names) {
      nextPick = names;
    },
    shareFiles(n, names) {
      shared = names ?? Array.from({ length: n }, (_, i) => `Foto-${i + 1}.jpg`);
    },
    fileArrives(name, size, reason) {
      const f: ExchangeFile = {
        token: hex(2_000_000 + counter++),
        peer: FAKE_PEER,
        id: hex(3_000_000 + counter++),
        direction: 'in',
        name,
        size,
        risk: PLAIN.test(name) ? 'plain' : 'other',
        state: 'asking',
        mime: '',
        reason: reason ?? (size > 100 * 1024 * 1024 ? 'large' : null),
        done: 0,
        at: Date.now(),
      };
      files.push(f);
      if (f.reason) fileChanged(f.token, false);
      else stream(f);
      return f.token;
    },
    setClipboard(text, sensitive = false) {
      fakeClip = text === null ? null : { text, sensitive };
    },
    setUsed(bytes) {
      used = bytes;
    },
    setFileState(token, state, reason = null) {
      const f = files.find((x) => x.token === token);
      if (!f) return;
      f.state = state;
      f.reason = reason;
      fileChanged(token, false);
    },
  };
  try {
    (globalThis as { __exchangeFake?: FakeExchangeHooks }).__exchangeFake = hooks;
  } catch {
    // frozen global: tests simply cannot inject
  }

  return {
    side,
    status: async () => {
      if (side !== 'pc') throw new Error('unsupported');
      return {
        running: true,
        enabled,
        devices: [{ ...device }],
        queued: [...queued],
        files: files.map((f) => ({ ...f })),
      };
    },
    send: async (peer, item) => {
      if (side !== 'pc') throw new Error('unsupported');
      if (peer !== FAKE_PEER) throw new Error('not-found');
      if (!valid(item.kind, item.body)) throw new Error('bad-item');
      if (!queued.some((q) => q.id === item.id))
        queued.push({ peer, id: item.id, state: 'queued' });
      flush();
    },
    take: async () => ({ items: [...inbox], answers: [...answers] }),
    confirm: async (items, done = []) => {
      for (let i = inbox.length - 1; i >= 0; i--) {
        const it = inbox[i];
        if (it && items.some((k) => k.peer === it.peer && k.id === it.id)) inbox.splice(i, 1);
      }
      for (let i = answers.length - 1; i >= 0; i--) {
        const a = answers[i];
        if (a && done.some((k) => k.peer === a.peer && k.id === a.id)) answers.splice(i, 1);
      }
    },
    setEnabled: async (on) => {
      enabled = on;
      flush();
    },
    setDevice: async (_id, on, paused) => {
      device.on = on;
      device.paused = paused;
      flush();
    },
    // the phone's shell says nothing outside a session (as the real one)
    onChanged: (cb) => {
      if (side !== 'pc') return () => undefined;
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    files: async () => files.map((f) => ({ ...f })),
    onFile: (cb) => {
      if (side !== 'pc') return () => undefined;
      fileListeners.add(cb);
      return () => fileListeners.delete(cb);
    },
    // a cached copy goes out on the open session (as the shell's worker does), else it waits
    sendFile: async (token) => {
      if (side !== 'phone') throw new Error('unsupported');
      if (!/^[0-9a-f]{32}$/.test(token)) throw new Error('not-found');
      const f = outgoing('Foto.jpg');
      files.push(f);
      sendQueued();
      return f.token;
    },
    // as the shell: the held files go with the call (a second tap sends nothing twice)
    sendShared: async () => {
      if (side !== 'phone') throw new Error('unsupported');
      const names = shared;
      shared = [];
      return queueNames(names);
    },
    pickFiles: async (peer) => {
      if (side === 'pc') {
        if (peer !== FAKE_PEER) throw new Error('not-found');
        if (!enabled || !device.on || device.paused) throw new Error('paused');
        if (nextPick.length === 0) throw new Error('cancelled');
      }
      return queueNames(nextPick);
    },
    dropFiles: (peer, dropped) => {
      if (side !== 'pc' || dropped.length === 0) return false;
      setTimeout(() => {
        const ok = peer === FAKE_PEER && enabled && device.on && !device.paused;
        const outcome = ok
          ? { queued: queueNames(dropped.map((f) => f.name)), error: null }
          : { queued: { tokens: [], tooLarge: 0, unreadable: 0 }, error: 'paused' };
        for (const l of dropListeners) l(outcome);
      }, 50);
      return true;
    },
    dragStarted: async () => undefined,
    onDropped: (cb) => {
      dropListeners.add(cb);
      return () => dropListeners.delete(cb);
    },
    answerFiles: async (tokens, yes) => {
      let n = 0;
      for (const t of tokens) {
        const f = files.find((x) => x.token === t && x.direction === 'in' && x.state === 'asking');
        if (!f) continue;
        n++;
        f.reason = null;
        if (yes) stream(f);
        else {
          f.state = 'declined';
          fileChanged(f.token, false);
        }
      }
      return n;
    },
    withdrawFile: async (token) => {
      const f = files.find((x) => x.token === token && x.direction === 'out' && !finished(x));
      if (!f) return false;
      f.state = 'cancelled';
      fileChanged(token, false);
      return true;
    },
    forgetFiles: async (tokens) => {
      for (let i = files.length - 1; i >= 0; i--) {
        const f = files[i]!;
        if (tokens.includes(f.token) && finished(f)) files.splice(i, 1);
      }
    },
    resendFile: async (token) => {
      const f = files.find((x) => x.token === token && x.direction === 'out' && finished(x));
      if (!f) throw new Error('not-found');
      if (f.name.startsWith('gone')) throw new Error('gone');
      files.splice(files.indexOf(f), 1);
      return queueNames([f.name]).tokens[0]!;
    },
    openFile: async (token) => {
      if (side !== 'pc') throw new Error('unsupported');
      const f = files.find((x) => x.token === token);
      // as the shell: only a received, finished, plain file
      if (!f || f.direction !== 'in' || f.state !== 'done' || f.risk !== 'plain')
        throw new Error('not-openable');
      calls.open.push(token);
    },
    readFile: async (token) => {
      if (side !== 'pc') throw new Error('unsupported');
      const f = files.find((x) => x.token === token);
      // as the shell: only a received, finished, plain file of at most 10 MB
      if (!f || f.direction !== 'in' || f.state !== 'done') throw new Error('gone');
      if (f.risk !== 'plain') throw new Error('not-readable');
      if (f.size > DOCUMENT_MAX_BYTES) throw new Error('too-large');
      calls.read.push(token);
      return new Blob([new Uint8Array(f.size)], { type: f.mime });
    },
    revealFile: async (token) => {
      if (side !== 'pc') throw new Error('unsupported');
      calls.reveal.push(token);
    },
    shareFile: async (token) => {
      if (side !== 'phone') throw new Error('unsupported');
      calls.share.push(token);
    },
    saveFileAs: async (token) => {
      if (side !== 'phone') throw new Error('unsupported');
      calls.save.push(token);
      return true;
    },
    thumbnail: async (token) => {
      const f = files.find((x) => x.token === token);
      if (!f || f.direction !== 'in' || f.state !== 'done' || !IMAGE.test(f.name)) return null;
      const bytes = Uint8Array.from(atob(PREVIEW), (c) => c.charCodeAt(0));
      return new Blob([bytes], { type: 'image/png' });
    },
    folder: async () => {
      if (side !== 'pc') throw new Error('unsupported');
      return { name: 'Nemo', chosen: false };
    },
    chooseFolder: async () => 'cancelled',
    resetFolder: async () => undefined,
    revealFolder: async () => undefined,
    ...(side === 'phone' ? { space: async () => ({ used, cap: 2048 * 1024 * 1024 }) } : {}),
    open: async (onEvent) => {
      if (side !== 'phone') throw new Error('unsupported');
      if (refuse) throw new Error(refuse);
      phoneEvents = onEvent;
      sendQueued();
      let closed = false;
      const mine = onEvent;
      const alive = () => !closed && phoneEvents === mine;
      return {
        send: async (item) => {
          if (!alive()) throw new Error('closed');
          if (!valid(item.kind, item.body)) throw new Error('bad-item');
          setTimeout(() => {
            if (alive()) onEvent({ type: 'answer', id: item.id, state: 'delivered' });
          }, 200);
        },
        ping: async () => {
          if (!alive()) throw new Error('closed');
        },
        close: async () => {
          closed = true;
          if (phoneEvents === mine) phoneEvents = null;
        },
      };
    },
  };
}
