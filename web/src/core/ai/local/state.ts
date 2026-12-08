/**
 * State of the built-in local model for the UI and the pipeline: what the shell reports, a running
 * download or load, and the lazy load before the first request. The model itself lives in Rust.
 */
import { create } from 'zustand';
import { getPlatform } from '@/core/platform';
import type { LocalModelImport, LocalModelStatus } from '@/core/platform/localModel';
import { builtinBeyondChat } from './availability';
import { downloadUrl, findModelByFile, isVerifiable, type CatalogueModel } from './catalogue';
import { forgetOwnMeta, isOwnFile, suggestTemplate, writeOwnMeta } from './own';
import { getLocalPrefs } from './prefs';

type Busy = 'download' | 'import' | 'load' | 'unload' | undefined;

interface LocalModelState {
  status?: LocalModelStatus;
  busy: Busy;
  progress?: { done: number; total: number };
  /** File of the model being downloaded (set while `busy` is `download`). */
  downloadFile?: string;
  /** Short code of the last failure (`checksum`, `network`, `not-downloaded`, …). */
  error?: string;
  refresh(): Promise<void>;
  download(model: CatalogueModel): Promise<void>;
  cancelDownload(): void;
  /** Stops the download without an error; the part stays (`status.partials`) and `download` resumes it. */
  pauseDownload(): void;
  remove(file: string): Promise<void>;
  /**
   * "Eigene GGUF-Datei hinzufügen": the shell's file dialog, then the copy with its checksum. Remembers
   * the label and a guessed template; `undefined` when the dialog was closed or the copy failed
   * (`error` says why). `cancelDownload` stops the copy.
   */
  importOwn(): Promise<LocalModelImport | undefined>;
  /** Deletes the part of an unfinished download. */
  discardPartial(file: string): Promise<void>;
  load(file?: string): Promise<boolean>;
  unload(): Promise<void>;
}

let downloadAbort: AbortController | undefined;
/** Set by `pauseDownload`: the abort that follows is not an error. */
let pausing = false;
let loading: Promise<boolean> | undefined;
let loadingFile: string | undefined;
/** Tail of the `withLocalModel` section chain; never rejects, so a failing section does not break the next. */
let tail: Promise<unknown> = Promise.resolve();

/** A download or an import runs: it owns `busy` and its progress until it ends. */
const transferring = (b: Busy) => b === 'download' || b === 'import';

const codeOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** The context window (tokens) the local model is loaded with: prompt and answer together. */
export const LOCAL_CONTEXT_TOKENS = 4096;

export const useLocalModel = create<LocalModelState>((set, get) => ({
  busy: undefined,
  async refresh() {
    try {
      set({ status: await getPlatform().localModel.status() });
    } catch (e) {
      set({ error: codeOf(e) });
    }
  },
  async download(model) {
    if (get().busy || !isVerifiable(model)) return;
    downloadAbort = new AbortController();
    pausing = false;
    set({
      busy: 'download',
      downloadFile: model.file,
      progress: { done: 0, total: model.bytes },
      error: undefined,
    });
    try {
      await getPlatform().localModel.download(
        { file: model.file, url: downloadUrl(model), sha256: model.sha256, bytes: model.bytes },
        (done, total) => set({ progress: { done, total } }),
        downloadAbort.signal,
      );
    } catch (e) {
      if (!(pausing && codeOf(e) === 'cancelled')) set({ error: codeOf(e) });
    } finally {
      downloadAbort = undefined;
      pausing = false;
      // A load that started while the download ran owns `busy` from here on (it left it alone).
      set({ busy: loading ? 'load' : undefined, downloadFile: undefined, progress: undefined });
      await get().refresh();
    }
  },
  cancelDownload: () => downloadAbort?.abort(),
  pauseDownload() {
    if (!downloadAbort) return;
    pausing = true;
    downloadAbort.abort();
  },
  async remove(file) {
    try {
      await getPlatform().localModel.remove(file);
      if (isOwnFile(file)) forgetOwnMeta(file);
    } catch (e) {
      set({ error: codeOf(e) });
    }
    await get().refresh();
  },
  discardPartial: (file) => get().remove(file),
  async importOwn() {
    if (get().busy) return undefined;
    downloadAbort = new AbortController();
    pausing = false;
    set({ busy: 'import', progress: undefined, error: undefined });
    try {
      const done = await getPlatform().localModel.importFile(
        (d, total) => set({ progress: { done: d, total } }),
        downloadAbort.signal,
      );
      if (done) {
        const template = suggestTemplate(done.name);
        writeOwnMeta(done.file, {
          label: done.name.replace(/\.gguf$/i, '').slice(0, 80),
          sha256: done.sha256,
          ...(template ? { template } : {}),
        });
      }
      return done;
    } catch (e) {
      if (codeOf(e) !== 'cancelled') set({ error: codeOf(e) });
      return undefined;
    } finally {
      downloadAbort = undefined;
      set({ busy: loading ? 'load' : undefined, progress: undefined });
      await get().refresh();
    }
  },
  async load(file) {
    const prefs = getLocalPrefs();
    const target = file ?? prefs.file;
    if (!target) return false;
    if (loading) {
      if (loadingFile === target) return loading;
      await loading; // another file is on its way in: load this one after it
      return get().load(target);
    }
    loadingFile = target;
    loading = (async () => {
      // A running download or import keeps its `busy` (its progress UI stays).
      if (!transferring(get().busy)) set({ busy: 'load', error: undefined });
      else set({ error: undefined });
      try {
        const service = getPlatform().localModel;
        const devices = (await service.status()).devices;
        await service.load(target, {
          gpu: prefs.gpu && devices.some((d) => d.gpu),
          context: LOCAL_CONTEXT_TOKENS,
        });
        return true;
      } catch (e) {
        set({ error: codeOf(e) });
        return false;
      } finally {
        // Cleared before the refresh: a download ending meanwhile must not hand `busy` to a finished load.
        loading = undefined;
        loadingFile = undefined;
        if (!transferring(get().busy)) set({ busy: undefined });
        await get().refresh();
      }
    })();
    return loading;
  },
  async unload() {
    set({ busy: 'unload' });
    try {
      await getPlatform().localModel.unload();
    } finally {
      set({ busy: undefined });
      await get().refresh();
    }
  },
}));

/**
 * Can stage 1 be asked right now (or after the lazy load)? Synchronous on purpose: it reads the last
 * status the shell reported, so the pipeline does not wait for the shell before trying the rules.
 */
export function localStageReady(): boolean {
  const { status } = useLocalModel.getState();
  const prefs = getLocalPrefs();
  if (!builtinBeyondChat(getPlatform().kind)) return false; // the phone: chat only
  if (!prefs.first || !prefs.file || !status || status.unavailable) return false;
  const present = status.models.some((m) => m.file === prefs.file);
  return present && findModelByFile(prefs.file) !== undefined;
}

/** Is a local model loaded or being loaded? Drives the "cloud fallback off by default" rule. */
export function localModelActive(): boolean {
  const { status } = useLocalModel.getState();
  const prefs = getLocalPrefs();
  return Boolean(
    builtinBeyondChat(getPlatform().kind) &&
    prefs.first &&
    prefs.file &&
    status &&
    !status.unavailable &&
    status.models.some((m) => m.file === prefs.file) &&
    findModelByFile(prefs.file) !== undefined, // an own file never serves the entry stage
  );
}

/**
 * Loads `file` (default: the chosen model) if it is not loaded yet, replacing another loaded one (once,
 * shared by concurrent requests for the same file). Without `autoLoad` nothing is loaded.
 */
export async function ensureLoaded(file?: string): Promise<boolean> {
  // Never swap the model under a running `withLocalModel` section.
  await tail;
  return loadIfNeeded(file);
}

/**
 * Runs `run` with `file` (default: the chosen model) loaded, one section after another: another
 * caller cannot swap the model between this load and this generate. `undefined` without calling
 * `run` when the model cannot be loaded, or when `signal` aborted while the section waited its turn
 * (then nothing is loaded for it). `force` loads even with "Automatisch laden" off (a click that
 * asks for exactly this model).
 */
export function withLocalModel<T>(
  file: string | undefined,
  run: () => Promise<T>,
  signal?: AbortSignal,
  force = false,
): Promise<T | undefined> {
  const section = tail.then(async () => {
    if (signal?.aborted) return undefined;
    if (!(await loadIfNeeded(file, force)) || signal?.aborted) return undefined;
    return await run();
  });
  tail = section.catch(() => undefined);
  return section;
}

async function loadIfNeeded(file?: string, force = false): Promise<boolean> {
  const prefs = getLocalPrefs();
  const target = file ?? prefs.file;
  const status = await getPlatform().localModel.status();
  if (status.loaded?.file === target) return true;
  if (!prefs.autoLoad && !force) return false;
  return useLocalModel.getState().load(target);
}
