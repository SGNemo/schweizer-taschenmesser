/**
 * A bank file another app shared with Nemo (Android "Teilen" / "Öffnen mit"; finance & saving package 4b), handed from
 * the app shell (`quickCapture/nativeShare.ts`, which owns the share plugin) to the finance module. Only in memory:
 * the file's name, size and a way to read its bytes – the bytes themselves are read by finance after its checks.
 *
 * Lives in `core` because the shell may not import a module; both only meet here.
 */
export interface SharedBankFile {
  name: string;
  size: number;
  /** Reads the bytes (only called after the name and size passed the checks). */
  read(): Promise<ArrayBuffer>;
  /** Deletes the private copy once the line is answered. */
  release(): void;
}

/** Where the PWA's service worker hands a shared file over once (`/share-file/<token>`; `pwa/shareTarget.ts`). */
export const SHARE_FILE_PATH = '/share-file/';

let queue: SharedBankFile[] = [];
const listeners = new Set<() => void>();

/** Offers a shared file; the finance module takes it with `takeSharedBankFiles`. */
export function offerSharedBankFile(file: SharedBankFile): void {
  queue.push(file);
  for (const l of listeners) l();
}

/** Every waiting file, oldest first, each once. */
export function takeSharedBankFiles(): SharedBankFile[] {
  const out = queue;
  queue = [];
  return out;
}

/** Calls back when a file is offered. Returns an unsubscribe function. */
export function onSharedBankFile(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Tests only. */
export function resetSharedBankFiles(): void {
  queue = [];
  listeners.clear();
}
