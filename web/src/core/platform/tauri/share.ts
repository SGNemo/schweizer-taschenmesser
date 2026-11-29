import { invoke } from '@tauri-apps/api/core';
import { webShare } from '../web';
import type { ShareService, SharedContent, SharedFile, ShortcutTarget } from '../types';

const SHORTCUT_TARGETS: readonly ShortcutTarget[] = ['capture', 'search', 'today'];

/** Raw plugin answer: `open` is checked against the fixed list before the app sees it. */
type RawShared = Omit<SharedContent, 'open'> & { open?: string | null };

/** Raw answer of `take_pending_file`. */
interface RawPendingFile {
  file?: { name?: unknown; size?: unknown; path?: unknown } | null;
  waiting?: boolean;
}

const base64Bytes = (data: string): Uint8Array =>
  Uint8Array.from(atob(data), (c) => c.charCodeAt(0));

/**
 * Android: the `share-intent` plugin keeps the latest ACTION_SEND text, or the screen a launcher
 * shortcut / the quick-settings tile asked for, until we take it. Bank files (finance, package 4b)
 * wait as private copies until `releaseFile`.
 */
export function createShare(supported: boolean): ShareService {
  if (!supported) return webShare;
  return {
    supported,
    async takePending() {
      const shared = await invoke<RawShared | null>('plugin:share-intent|take_pending');
      if (!shared) return undefined;
      const { open, ...rest } = shared;
      const target = SHORTCUT_TARGETS.find((t) => t === open);
      return target ? { ...rest, open: target } : rest;
    },
    async takePendingFile() {
      const raw = await invoke<RawPendingFile | null>('plugin:share-intent|take_pending_file');
      if (raw?.waiting) return 'waiting';
      const f = raw?.file;
      if (!f || typeof f.name !== 'string' || typeof f.size !== 'number') return undefined;
      const out: SharedFile = { name: f.name, size: f.size };
      if (typeof f.path === 'string' && f.path) out.path = f.path;
      return out;
    },
    async readFile(path) {
      const { data } = await invoke<{ data: string }>('plugin:share-intent|read_file', { path });
      return base64Bytes(data);
    },
    async releaseFile(path) {
      await invoke('plugin:share-intent|release_file', { path });
    },
  };
}
