/**
 * The watched folder for bank exports (finance & saving package 4b; desktop only, off by default). While the app runs
 * – never in the background – it looks into the one folder at start, when the window gets the focus and every 60 s;
 * each new bank file becomes an import line (the same line as a drop, quiet). Nothing is written before
 * "Übernehmen"; the file stays in its folder (Nemo never moves or deletes it).
 *
 * "Seen" is keyed by name + size + modified time (a file rewritten in place counts as new), device-local in `_meta`
 * `finance.folderSeen`, never synced. Files lying in the folder when it is chosen are recorded as seen, not read.
 */
import { create } from 'zustand';
import { getMeta, setMeta } from '@/core/db/metaKv';
import { getPlatform } from '@/core/platform';
import type { BankFolderFile, BankFolderService } from '@/core/platform/types';
import { addBankFile } from './line';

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
let running: Promise<void> | undefined;
let detach: (() => void) | undefined;

/** One look into the folder (never two at once). */
export function look(): Promise<void> {
  running ??= lookOnce().finally(() => {
    running = undefined;
  });
  return running;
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
  const seen = await d.getSeen();
  const known = new Set(seen);
  const fresh = listing.files
    .filter((f) => !known.has(keyOf(f)))
    .sort((a, b) => a.modified - b.modified || a.name.localeCompare(b.name));
  if (fresh.length === 0) return;
  // Recorded first: a file is offered once, even when its line is dismissed or the app closes.
  await d.setSeen([...seen, ...fresh.map(keyOf)]);
  for (const f of fresh) {
    const folder = d.folder;
    await d
      .add(
        {
          name: f.name,
          size: f.size,
          arrayBuffer: async () => {
            const bytes = await folder.read(f.name);
            return bytes.buffer.slice(
              bytes.byteOffset,
              bytes.byteOffset + bytes.byteLength,
            ) as ArrayBuffer;
          },
        },
        { source: 'folder' },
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
  stopTimer();
  detach?.();
  detach = undefined;
  deps = undefined;
}

/**
 * "Ordner wählen": the system dialog (Rust). On `set` every file already in the folder is recorded as seen – they are
 * not read by themselves – and the watch starts.
 */
export async function chooseFolder(): Promise<'set' | 'refused' | 'cancelled'> {
  const d = deps;
  if (!d?.folder) return 'cancelled';
  const answer = await d.folder.choose();
  if (answer !== 'set') return answer;
  const listing = await d.folder.list().catch(() => null);
  await d.setSeen((listing?.files ?? []).map(keyOf));
  useBankFolder.setState({ folder: listing?.folder ?? null, gone: listing?.gone ?? false });
  if (listing && !listing.gone) startTimer();
  return answer;
}

/** "Ordner nicht mehr beobachten": the watch stops at once; the folder is untouched. */
export async function forgetFolder(): Promise<void> {
  const d = deps;
  if (!d?.folder) return;
  await d.folder.forget();
  stopTimer();
  useBankFolder.setState({ folder: null, gone: false });
}

/** Tests only: whether the 60-second timer runs. */
export const watching = (): boolean => timer !== undefined;
