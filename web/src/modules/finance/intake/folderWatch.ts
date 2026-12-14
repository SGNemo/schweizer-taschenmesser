/**
 * The watched folder for bank exports (finance & saving package 4b; desktop only, off by default). While the app runs
 * – never in the background – it looks into the one folder at start, when the window gets the focus and every 60 s;
 * each new bank file becomes an import line (the same line as a drop, quiet). Nothing is written before
 * "Übernehmen"; the file stays in its folder (Nemo never moves or deletes it).
 *
 * "Seen" is keyed by name + size + modified time (a file rewritten in place counts as new), device-local in `_meta`
 * `finance.folderSeen`, never synced. Files lying in the folder when it is chosen are recorded as seen, not read. A
 * new file is recorded once its line is answered ("Übernehmen", "Nicht übernehmen", a refusal); until then it is only
 * held in memory, so a line the app closed before it was answered comes back at the next start. A read that fails
 * ends by Rust's word: `io` (the bank app still writing) is tried at the next look, the third time it is a line
 * "Das hat nicht geklappt." that is not recorded as seen; `gone`/`none` (folder away or forgotten) make no line and
 * are tried again; `notAllowed` (the file vanished) makes no line and is left until the next start; `tooLarge` is its
 * sentence.
 */
import { create } from 'zustand';
import { getMeta, setMeta } from '@/core/db/metaKv';
import { getPlatform } from '@/core/platform';
import type { BankFolderFile, BankFolderService } from '@/core/platform/types';
import { RetryLater, addBankFile } from './line';

export const SEEN_KEY = 'finance.folderSeen';
export const WATCH_MS = 60_000;
/** Most remembered files (the newest stay): a folder "just for bank exports" holds far fewer. */
const MAX_SEEN = 1000;

const keyOf = (f: BankFolderFile) => `${f.name}\u0000${f.size}\u0000${f.modified}`;

interface FolderState {
  /** `undefined` until the first look; `null` = no folder chosen. */
  folder?: string | null;
  gone: boolean;
}

/** What the settings row shows. */
export const useBankFolder = create<FolderState>(() => ({ gone: false }));

export interface WatchDeps {
  folder: BankFolderService | undefined;
  getSeen(): Promise<string[]>;
  setSeen(keys: string[]): Promise<void>;
  add: typeof addBankFile;
  every: number;
  win:
    | Pick<Window, 'addEventListener' | 'removeEventListener' | 'setInterval' | 'clearInterval'>
    | undefined;
}

const defaults = (): WatchDeps => ({
  folder: getPlatform().bankFolder,
  getSeen: async () => (await getMeta<string[]>(SEEN_KEY)) ?? [],
  setSeen: (keys) => setMeta(SEEN_KEY, keys.slice(-MAX_SEEN)),
  add: addBankFile,
  every: WATCH_MS,
  win: typeof window === 'undefined' ? undefined : window,
});

let deps: WatchDeps | undefined;
let timer: number | undefined;
let detach: (() => void) | undefined;
/** Files offered this run whose line is not answered yet (never offered twice). */
const offered = new Set<string>();
/** Failed reads per file this run: after the third its line says "Das hat nicht geklappt." instead of retrying. */
const tries = new Map<string, number>();
const MAX_TRIES = 3;

/**
 * One step at a time: a look, "Ordner wählen" (whose dialog gives the window its focus back, which starts a look) and
 * every change of "seen" run one after the other.
 */
let chain: Promise<unknown> = Promise.resolve();
function serial<T>(job: () => Promise<T>): Promise<T> {
  const next = chain.then(job, job);
  chain = next.catch(() => undefined);
  return next;
}

let looking: Promise<void> | undefined;
/** One look into the folder (a look asked for while one waits or runs is that one). */
export function look(): Promise<void> {
  looking ??= serial(lookOnce).finally(() => {
    looking = undefined;
  });
  return looking;
}

/** The line of a folder file was answered: from now on it is seen. */
function answered(d: WatchDeps, key: string): Promise<void> {
  offered.delete(key);
  tries.delete(key);
  return serial(async () => {
    const seen = await d.getSeen();
    if (!seen.includes(key)) await d.setSeen([...seen, key]);
  });
}

async function lookOnce(): Promise<void> {
  const d = deps;
  if (!d?.folder) return;
  let listing;
  try {
    listing = await d.folder.list();
  } catch {
    return;
  }
  if (!listing) {
    useBankFolder.setState({ folder: null, gone: false });
    return stopTimer();
  }
  useBankFolder.setState({ folder: listing.folder, gone: listing.gone });
  if (listing.gone) return stopTimer();
  startTimer();
  const known = new Set(await d.getSeen());
  const fresh = listing.files
    .filter((f) => !known.has(keyOf(f)) && !offered.has(keyOf(f)))
    .sort((a, b) => a.modified - b.modified || a.name.localeCompare(b.name));
  for (const f of fresh) {
    const key = keyOf(f);
    const folder = d.folder;
    offered.add(key);
    /** How the read ended, when it did not deliver: decides what "answered" means for this file. */
    let outcome: 'retry' | 'skip' | 'unseen' | undefined;
    // Not awaited: the line's own steps must not hold the next look or "Ordner wählen".
    void d
      .add(
        {
          name: f.name,
          size: f.size,
          arrayBuffer: async () => {
            try {
              const bytes = await folder.read(f.name);
              return bytes.buffer.slice(
                bytes.byteOffset,
                bytes.byteOffset + bytes.byteLength,
              ) as ArrayBuffer;
            } catch (e) {
              // Over 5 MB by now: its sentence, and it counts as answered.
              if (e === 'tooLarge') throw e;
              // The folder went away (or was forgotten) between list and read: no line; the next look says so.
              if (e === 'gone' || e === 'none') {
                outcome = 'retry';
                throw new RetryLater();
              }
              // The file vanished or is no plain file any more: no line, not offered again in this run.
              if (e === 'notAllowed') {
                outcome = 'skip';
                throw new RetryLater();
              }
              // A passing trouble (the bank app still writing) is tried again at the next look; the third time the
              // line says "Das hat nicht geklappt." – and the next start tries once more (it is not recorded as seen).
              const n = (tries.get(key) ?? 0) + 1;
              tries.set(key, n);
              if (n >= MAX_TRIES) {
                outcome = 'unseen';
                throw e;
              }
              outcome = 'retry';
              throw new RetryLater();
            }
          },
        },
        {
          source: 'folder',
          // Read and answered (or refused for its size): seen. Otherwise as the read ended.
          release: () => {
            if (outcome === 'retry') offered.delete(key);
            else if (outcome === undefined) void answered(d, key);
          },
        },
      )
      .catch(() => undefined);
  }
}

function startTimer(): void {
  if (timer !== undefined || !deps?.win) return;
  timer = deps.win.setInterval(() => void look(), deps.every);
}

function stopTimer(): void {
  if (timer !== undefined) deps?.win?.clearInterval(timer);
  timer = undefined;
}

/**
 * Starts the watch (finance's `start()`); returns the stop. Without the desktop service nothing happens; without a
 * chosen folder there is no timer, only the look at start and on focus.
 */
export function startFolderWatch(over: Partial<WatchDeps> = {}): () => void {
  deps = { ...defaults(), ...over };
  if (!deps.folder?.supported) return () => undefined;
  const onFocus = () => void look();
  deps.win?.addEventListener('focus', onFocus);
  const win = deps.win;
  detach = () => win?.removeEventListener('focus', onFocus);
  void look();
  return stopFolderWatch;
}

export function stopFolderWatch(): void {
  // `offered` stays: a line still waiting from before (finance off and on again) is not offered twice.
  stopTimer();
  detach?.();
  detach = undefined;
  deps = undefined;
}

/**
 * "Ordner wählen": the system dialog (Rust). On `set` every file already in the folder is recorded as seen – they are
 * not read by themselves – and the watch starts.
 */
export function chooseFolder(): Promise<'set' | 'refused' | 'cancelled'> {
  const d = deps;
  if (!d?.folder) return Promise.resolve('cancelled');
  const folder = d.folder;
  // In line with the looks: the focus the closing dialog gives back cannot read the new folder before it is recorded.
  return serial(async () => {
    const answer = await folder.choose();
    tries.clear();
    if (answer !== 'set') return answer;
    const listing = await folder.list().catch(() => null);
    await d.setSeen((listing?.files ?? []).map(keyOf));
    useBankFolder.setState({ folder: listing?.folder ?? null, gone: listing?.gone ?? false });
    if (listing && !listing.gone) startTimer();
    return answer;
  });
}

/** "Ordner nicht mehr beobachten": the watch stops at once; the folder is untouched. */
export function forgetFolder(): Promise<void> {
  const d = deps;
  if (!d?.folder) return Promise.resolve();
  const folder = d.folder;
  // In line with the looks: a look still listing cannot show the folder again after it was forgotten.
  return serial(async () => {
    await folder.forget();
    tries.clear();
    stopTimer();
    useBankFolder.setState({ folder: null, gone: false });
  });
}

/** Tests only: forgets what this run offered and tried. */
export function resetFolderWatch(): void {
  stopFolderWatch();
  offered.clear();
  tries.clear();
}

/** Tests only: whether the 60-second timer runs. */
export const watching = (): boolean => timer !== undefined;
