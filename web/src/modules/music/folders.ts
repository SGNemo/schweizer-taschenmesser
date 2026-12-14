/**
 * Folders for playlists (the playlists tab): a name, open or folded, and the playlists in it, in the user's order.
 * Spotify's Web API has no folders, so they live on this device, next to the tab's filter and sort (`playlistFilter`):
 * only the folder's own name and the playlists' ids, never a playlist's name or anything Spotify sends. A playlist is
 * in at most one folder; one that is gone from the account stays in its folder's list but is not shown.
 */
import { randomId } from '@/core/db/util';

export interface PlaylistFolder {
  id: string;
  name: string;
  open: boolean;
  /** Playlist ids in the user's order. */
  playlists: string[];
}

export const FOLDERS_KEY = 'tm-music-folders';
const NAME_MAX = 60;

const isFolder = (f: unknown): f is PlaylistFolder => {
  const x = f as PlaylistFolder;
  return (
    !!x &&
    typeof x.id === 'string' &&
    typeof x.name === 'string' &&
    typeof x.open === 'boolean' &&
    Array.isArray(x.playlists) &&
    x.playlists.every((p) => typeof p === 'string')
  );
};

/** The stored folders in their order; anything unreadable counts as none. */
export function readFolders(storage: Storage = localStorage): PlaylistFolder[] {
  try {
    const raw = JSON.parse(storage.getItem(FOLDERS_KEY) ?? 'null') as { folders?: unknown } | null;
    return Array.isArray(raw?.folders) ? raw.folders.filter(isFolder) : [];
  } catch {
    return [];
  }
}

export function writeFolders(folders: readonly PlaylistFolder[], storage: Storage = localStorage) {
  try {
    storage.setItem(FOLDERS_KEY, JSON.stringify({ v: 1, folders }));
  } catch {
    // Storage full or off: the folders stay for this visit.
  }
}

const clean = (name: string) => name.trim().slice(0, NAME_MAX);

export function addFolder(folders: readonly PlaylistFolder[], name: string, id = randomId()) {
  const n = clean(name);
  if (!n) return [...folders];
  return [...folders, { id, name: n, open: true, playlists: [] }];
}

export function renameFolder(folders: readonly PlaylistFolder[], id: string, name: string) {
  const n = clean(name);
  return n ? folders.map((f) => (f.id === id ? { ...f, name: n } : f)) : [...folders];
}

/** Deletes the folder; its playlists are back with the others (nothing of Spotify's is touched). */
export const removeFolder = (folders: readonly PlaylistFolder[], id: string) =>
  folders.filter((f) => f.id !== id);

export const toggleFolder = (folders: readonly PlaylistFolder[], id: string) =>
  folders.map((f) => (f.id === id ? { ...f, open: !f.open } : f));

/** Puts a playlist at the end of a folder (out of any other), or back with the others (`null`). */
export function moveToFolder(
  folders: readonly PlaylistFolder[],
  playlistId: string,
  folderId: string | null,
): PlaylistFolder[] {
  return folders.map((f) => {
    const rest = f.playlists.filter((p) => p !== playlistId);
    return f.id === folderId
      ? { ...f, playlists: [...rest, playlistId] }
      : { ...f, playlists: rest };
  });
}

/** `ids` (the shown ones, in their new order) fill the slots the shown ones had; the rest keep their places. */
function refill(all: readonly string[], ids: readonly string[]): string[] {
  const shown = new Set(ids);
  const queue = ids.filter((id) => all.includes(id));
  return all.map((id) => (shown.has(id) ? (queue.shift() ?? id) : id));
}

/** The folders in a new order (ids from the drag; a search shows only some, the hidden ones keep their places). */
export function reorderFolders(folders: readonly PlaylistFolder[], ids: readonly string[]) {
  const byId = new Map(folders.map((f) => [f.id, f]));
  return refill(
    folders.map((f) => f.id),
    ids,
  ).map((id) => byId.get(id)!);
}

/**
 * A folder's playlists in a new order. `ids` are the shown ones (a search shows only some): the rest keep their
 * places, the shown ones fill the slots the shown ones had, in the new order.
 */
export function reorderInFolder(
  folders: readonly PlaylistFolder[],
  folderId: string,
  ids: readonly string[],
): PlaylistFolder[] {
  return folders.map((f) =>
    f.id === folderId ? { ...f, playlists: refill(f.playlists, ids) } : f,
  );
}

/** The folder a playlist is in, if any. */
export const folderOf = (folders: readonly PlaylistFolder[], playlistId: string) =>
  folders.find((f) => f.playlists.includes(playlistId));

/**
 * „Rückgängig“ after a delete: the folder back at its place, with the playlists that have not gone into another folder
 * since.
 */
export function restoreFolder(
  folders: readonly PlaylistFolder[],
  folder: PlaylistFolder,
  index: number,
): PlaylistFolder[] {
  if (folders.some((f) => f.id === folder.id)) return [...folders];
  const taken = new Set(folders.flatMap((f) => f.playlists));
  const next = [...folders];
  next.splice(Math.min(Math.max(index, 0), next.length), 0, {
    ...folder,
    playlists: folder.playlists.filter((p) => !taken.has(p)),
  });
  return next;
}
