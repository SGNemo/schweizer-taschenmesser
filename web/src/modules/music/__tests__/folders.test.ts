import { beforeEach, describe, expect, it } from 'vitest';
import {
  FOLDERS_KEY,
  addFolder,
  folderOf,
  moveToFolder,
  readFolders,
  removeFolder,
  renameFolder,
  reorderFolders,
  reorderInFolder,
  restoreFolder,
  toggleFolder,
  writeFolders,
  type PlaylistFolder,
} from '../folders';

const f = (id: string, playlists: string[] = [], name = id, open = true): PlaylistFolder => ({
  id,
  name,
  open,
  playlists,
});

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

describe('music folders', () => {
  it('addFolder trims, caps at 60 chars and ignores blank names', () => {
    const base = [f('a')];
    expect(addFolder(base, '   ', 'x')).toEqual(base);
    const added = addFolder(base, `  ${'n'.repeat(80)}  `, 'x');
    expect(added).toHaveLength(2);
    expect(added[1]).toEqual({ id: 'x', name: 'n'.repeat(60), open: true, playlists: [] });
  });

  it('renameFolder trims, caps and ignores blank names', () => {
    const base = [f('a', [], 'Alt'), f('b')];
    expect(renameFolder(base, 'a', '  ')).toEqual(base);
    expect(renameFolder(base, 'a', '  Neu  ')[0]?.name).toBe('Neu');
    expect(renameFolder(base, 'a', 'z'.repeat(70))[0]?.name).toHaveLength(60);
    expect(renameFolder(base, 'a', 'Neu')[1]).toEqual(base[1]);
  });

  it('toggleFolder flips only that folder', () => {
    const out = toggleFolder([f('a'), f('b')], 'a');
    expect(out.map((x) => x.open)).toEqual([false, true]);
  });

  it('moveToFolder takes the playlist out of any other folder; null takes it out', () => {
    const base = [f('a', ['p1', 'p2']), f('b', ['p3'])];
    const moved = moveToFolder(base, 'p1', 'b');
    expect(moved.map((x) => x.playlists)).toEqual([['p2'], ['p3', 'p1']]);
    expect(folderOf(moved, 'p1')?.id).toBe('b');
    const out = moveToFolder(moved, 'p1', null);
    expect(out.map((x) => x.playlists)).toEqual([['p2'], ['p3']]);
    expect(folderOf(out, 'p1')).toBeUndefined();
  });

  it('removeFolder leaves the other folders', () => {
    const base = [f('a', ['p1']), f('b', ['p2'])];
    expect(removeFolder(base, 'a')).toEqual([base[1]]);
  });

  it('reorderFolders with a subset keeps hidden folders in place', () => {
    const base = [f('a'), f('b'), f('c'), f('d')];
    expect(reorderFolders(base, ['d', 'b']).map((x) => x.id)).toEqual(['a', 'd', 'c', 'b']);
    expect(reorderFolders(base, ['d', 'c', 'b', 'a']).map((x) => x.id)).toEqual([
      'd',
      'c',
      'b',
      'a',
    ]);
  });

  it('reorderInFolder with a subset keeps hidden playlists in place', () => {
    const base = [f('x', ['a', 'b', 'c', 'd']), f('y', ['a2'])];
    const out = reorderInFolder(base, 'x', ['d', 'b']);
    expect(out[0]?.playlists).toEqual(['a', 'd', 'c', 'b']);
    expect(out[1]).toEqual(base[1]);
  });

  it('restoreFolder puts it back at its index and drops playlists that moved elsewhere', () => {
    const gone = f('b', ['p1', 'p2', 'p3']);
    const now = [f('a', ['p2']), f('c')];
    const out = restoreFolder(now, gone, 1);
    expect(out.map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(out[1]?.playlists).toEqual(['p1', 'p3']);
    expect(restoreFolder(now, gone, 99).map((x) => x.id)).toEqual(['a', 'c', 'b']);
  });

  it('restoreFolder is a no-op when the id already exists', () => {
    const now = [f('a', ['p1']), f('b')];
    expect(restoreFolder(now, f('b', ['p9']), 0)).toEqual(now);
  });

  describe('storage', () => {
    let s: Storage;
    beforeEach(() => {
      s = memoryStorage();
    });

    it('returns [] for garbage JSON, wrong shape or nothing stored', () => {
      expect(readFolders(s)).toEqual([]);
      s.setItem(FOLDERS_KEY, '{nope');
      expect(readFolders(s)).toEqual([]);
      s.setItem(FOLDERS_KEY, '"text"');
      expect(readFolders(s)).toEqual([]);
      s.setItem(FOLDERS_KEY, JSON.stringify({ v: 1, folders: 'x' }));
      expect(readFolders(s)).toEqual([]);
      s.setItem(FOLDERS_KEY, JSON.stringify([f('a')]));
      expect(readFolders(s)).toEqual([]);
    });

    it('filters invalid entries', () => {
      const good = f('a', ['p1']);
      s.setItem(
        FOLDERS_KEY,
        JSON.stringify({
          v: 1,
          folders: [
            good,
            null,
            { id: 1, name: 'x', open: true, playlists: [] },
            { id: 'b', name: 'x', open: 'yes', playlists: [] },
            { id: 'c', name: 'x', open: true, playlists: [1] },
            { id: 'd', name: 'x', open: true },
          ],
        }),
      );
      expect(readFolders(s)).toEqual([good]);
    });

    it('round-trips through write and read', () => {
      const folders = [f('a', ['p1', 'p2'], 'Eins', false), f('b', [], 'Zwei')];
      writeFolders(folders, s);
      expect(JSON.parse(s.getItem(FOLDERS_KEY) ?? '')).toEqual({ v: 1, folders });
      expect(readFolders(s)).toEqual(folders);
    });
  });
});
