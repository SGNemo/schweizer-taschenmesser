import { invoke } from '@tauri-apps/api/core';
import { webShare } from '../web';
import type {
  NoticeAnswer,
  ShareService,
  SharedContent,
  SharedFile,
  ShortcutTarget,
} from '../types';
import { answerKeyOf } from './answerKeys';

const SHORTCUT_TARGETS: readonly ShortcutTarget[] = [
  'capture',
  'search',
  'today',
  'planner',
  'weather',
  'calendar',
  'mail',
  'chat',
];

/** Raw plugin answer: `open` is checked against the fixed list before the app sees it. */
type RawShared = Omit<SharedContent, 'open' | 'files' | 'left'> & {
  open?: string | null;
  files?: unknown;
  left?: unknown;
};

/** A count the plugin gave (0–20 held, any left out); anything else is no count. */
const countOf = (n: unknown): number =>
  typeof n === 'number' && Number.isInteger(n) && n > 0 ? Math.min(n, 1000) : 0;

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
      const { open, files, left } = shared;
      const target = SHORTCUT_TARGETS.find((t) => t === open);
      // only the known fields: nothing else the plugin might carry reaches the page
      const out: SharedContent = {
        title: typeof shared.title === 'string' ? shared.title : '',
        text: typeof shared.text === 'string' ? shared.text : '',
      };
      if (target) out.open = target;
      // device exchange (package 3): only counts, never a name or a path
      if (countOf(files)) out.files = Math.min(countOf(files), 20);
      if (countOf(left)) out.left = countOf(left);
      return out;
    },
    async takeAnswers() {
      const raw = await invoke<{ answers?: unknown } | null>('plugin:share-intent|take_answers');
      const list = Array.isArray(raw?.answers) ? (raw.answers as unknown[]) : [];
      return list.flatMap((a): NoticeAnswer[] => {
        if (typeof a !== 'object' || a === null) return [];
        const { id, action } = a as { id?: unknown; action?: unknown };
        if (!Number.isInteger(id) || (action !== 'done' && action !== 'later15')) return [];
        const key = answerKeyOf(id as number);
        return key ? [{ key, answer: action }] : [];
      });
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
