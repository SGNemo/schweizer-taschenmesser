import { useCallback, useRef, useState } from 'react';
import type { Playlist } from '@/core/connectors/types';
import { t } from '@/strings';
import { tMusicPage } from '@/strings.musicPage';
import { useUiStore } from '@/stores/ui';
import {
  Button,
  Dialog,
  Form,
  FormActions,
  Icon,
  RowMenu,
  TextField,
  type RowMenuItem,
} from '@/ui';
import { SortableList } from '@/ui/SortableList';
import {
  moveToFolder,
  readFolders,
  removeFolder,
  reorderFolders,
  reorderInFolder,
  restoreFolder,
  toggleFolder,
  writeFolders,
  type PlaylistFolder,
} from '../folders';
import { COVER_PX } from '../useCover';
import { Cover } from './Cover';
import type { PlayerApi } from './types';
import styles from './Folders.module.css';

type Update = (change: (folders: PlaylistFolder[]) => PlaylistFolder[]) => void;

/** The folders of the playlists tab and a way to change them; every change is stored on this device at once. */
export function useFolders(): [PlaylistFolder[], Update] {
  const [folders, setFolders] = useState<PlaylistFolder[]>(readFolders);
  // The latest list, so a late „Rückgängig“ starts from what is there now, not from when it was offered.
  const current = useRef(folders);
  const update = useCallback<Update>((change) => {
    const next = change(current.current);
    current.current = next;
    setFolders(next);
    writeFolders(next);
  }, []);
  return [folders, update];
}

/** What the name dialog does: a new folder (for a playlist that goes straight into it), or a new name. */
export type FolderTarget =
  | { kind: 'new'; playlist?: { id: string; name: string } }
  | { kind: 'rename'; folder: PlaylistFolder };

/**
 * The folders above the loose tiles: each one a row to open and fold, with its playlists as rows under it. Folders and
 * the playlists in a folder are reordered by dragging the grip (mouse, a long press, or the keyboard). While a search or
 * filter is on, only folders with a match are shown, open, with the matches.
 */
export function FolderSection({
  api,
  folders,
  update,
  byId,
  shown,
  onRename,
}: {
  api: PlayerApi;
  folders: PlaylistFolder[];
  update: Update;
  byId: ReadonlyMap<string, Playlist>;
  /** The ids a search or filter lets through, or `null` when none is on. */
  shown: ReadonlySet<string> | null;
  onRename: (folder: PlaylistFolder) => void;
}) {
  const tm = tMusicPage.use();
  const toast = useUiStore((s) => s.toast);
  const [menu, setMenu] = useState<string | null>(null);
  const menuOf = (key: string) => ({
    open: menu === key,
    onOpenChange: (o: boolean) => setMenu(o ? key : null),
  });

  const rows = folders
    .map((folder) => ({
      folder,
      items: folder.playlists
        .map((id) => byId.get(id))
        .filter((p): p is Playlist => !!p && (!shown || shown.has(p.id))),
    }))
    .filter((r) => !shown || r.items.length > 0);
  if (rows.length === 0) return null;

  const remove = (folder: PlaylistFolder) => {
    const index = folders.findIndex((f) => f.id === folder.id);
    update((all) => removeFolder(all, folder.id));
    toast(tm.folderDeleted(folder.name), {
      label: t.ui.undo,
      run: () => update((all) => restoreFolder(all, folder, index)),
    });
  };

  return (
    <div className={styles.folders} data-testid="music-folders">
      <SortableList
        items={rows}
        getId={(r) => r.folder.id}
        getLabel={(r) => r.folder.name}
        onReorder={(ids) => update((all) => reorderFolders(all, ids))}
        renderItem={({ folder, items }, _i, handle) => {
          const open = folder.open || !!shown;
          const bodyId = `music-folder-${folder.id}`;
          const others = folders.filter((f) => f.id !== folder.id);
          return (
            <div className={styles.folder} data-testid="music-folder" data-folder={folder.name}>
              <div className={styles.head}>
                {handle}
                <button
                  type="button"
                  className={styles.toggle}
                  aria-expanded={open}
                  aria-controls={bodyId}
                  // Folding while a search is on would hide the matches; the search decides then.
                  onClick={() => !shown && update((all) => toggleFolder(all, folder.id))}
                >
                  <Icon name={open ? 'chevronDown' : 'chevronRight'} size={18} />
                  <Icon name="folder" size={18} />
                  <span className={styles.name}>{folder.name}</span>
                  <span className={styles.count}>{tm.playlistsCount(items.length)}</span>
                </button>
                <RowMenu
                  label={tm.folderMenu(folder.name)}
                  {...menuOf(`f:${folder.id}`)}
                  items={[
                    { id: 'rename', label: tm.folderRename, onSelect: () => onRename(folder) },
                    {
                      id: 'delete',
                      label: tm.folderDelete,
                      danger: true,
                      onSelect: () => remove(folder),
                    },
                  ]}
                />
              </div>
              {open ? (
                <div id={bodyId} className={styles.body}>
                  {items.length === 0 ? (
                    <p className={styles.empty}>{tm.folderEmpty}</p>
                  ) : (
                    <SortableList
                      items={items}
                      getId={(p) => p.id}
                      getLabel={(p) => p.name}
                      onReorder={(ids) => update((all) => reorderInFolder(all, folder.id, ids))}
                      renderItem={(p, _j, grip) => (
                        <div className={styles.row} data-testid="music-folder-item">
                          {grip}
                          <button
                            type="button"
                            className={styles.open}
                            onClick={() =>
                              api.open({
                                type: 'playlist',
                                id: p.id,
                                name: p.name,
                                back: 'playlists',
                              })
                            }
                          >
                            <Cover
                              ctx={api.np.ctx}
                              item={p}
                              px={COVER_PX.row}
                              alt={p.name}
                              className={styles.cover}
                              icon={16}
                            />
                            <span className={styles.rowName}>{p.name}</span>
                            {p.trackCount !== undefined ? (
                              <span className={styles.count}>{tm.tracks(p.trackCount)}</span>
                            ) : null}
                          </button>
                          <RowMenu
                            label={tm.playlistMenu(p.name)}
                            {...menuOf(`p:${p.id}`)}
                            items={[
                              {
                                id: 'out',
                                label: tm.takeOut,
                                onSelect: () => {
                                  update((all) => moveToFolder(all, p.id, null));
                                  toast(tm.takenOut(p.name));
                                },
                              },
                              ...(others.length > 0
                                ? [
                                    {
                                      id: 'other',
                                      label: tm.moveToOther,
                                      onSelect: () => undefined,
                                      items: others.map((o) => ({
                                        id: o.id,
                                        label: o.name,
                                        onSelect: () => {
                                          update((all) => moveToFolder(all, p.id, o.id));
                                          toast(tm.movedTo(o.name));
                                        },
                                      })),
                                    },
                                  ]
                                : []),
                            ]}
                          />
                        </div>
                      )}
                    />
                  )}
                </div>
              ) : null}
            </div>
          );
        }}
      />
    </div>
  );
}

/** The ⋯ on a loose tile: into one of the folders, or into a new one. */
export function TileFolderMenu({
  playlist,
  folders,
  update,
  onNewFor,
}: {
  playlist: Playlist;
  folders: PlaylistFolder[];
  update: Update;
  onNewFor: (playlist: Playlist) => void;
}) {
  const tm = tMusicPage.use();
  const toast = useUiStore((s) => s.toast);
  const [open, setOpen] = useState(false);
  const newOne: RowMenuItem = {
    id: 'new',
    label: tm.moveToNewFolder,
    onSelect: () => onNewFor(playlist),
  };
  const items: RowMenuItem[] =
    folders.length === 0
      ? [newOne]
      : [
          {
            id: 'to',
            label: tm.moveToFolder,
            onSelect: () => undefined,
            items: [
              ...folders.map((f) => ({
                id: f.id,
                label: f.name,
                onSelect: () => {
                  update((all) => moveToFolder(all, playlist.id, f.id));
                  toast(tm.movedTo(f.name));
                },
              })),
              newOne,
            ],
          },
        ];
  return (
    <span className={styles.tileMenu}>
      <RowMenu
        label={tm.playlistMenu(playlist.name)}
        items={items}
        open={open}
        onOpenChange={setOpen}
      />
    </span>
  );
}

/** Name of a new folder, or a new name for one. */
export function FolderDialog({
  target,
  onClose,
  onSave,
}: {
  /** `null` = closed. */
  target: FolderTarget | null;
  onClose: () => void;
  onSave: (name: string) => void;
}) {
  const tm = tMusicPage.use();
  return (
    <Dialog
      open={target !== null}
      onClose={onClose}
      title={target?.kind === 'rename' ? tm.folderRenameTitle : tm.folderNewTitle}
      askAfterTyping
    >
      {target ? (
        <FolderForm
          key={target.kind === 'rename' ? target.folder.id : 'new'}
          initial={target.kind === 'rename' ? target.folder.name : ''}
          submitLabel={target.kind === 'rename' ? t.actions.save : tm.create}
          onClose={onClose}
          onSave={onSave}
        />
      ) : null}
    </Dialog>
  );
}

function FolderForm({
  initial,
  submitLabel,
  onClose,
  onSave,
}: {
  initial: string;
  submitLabel: string;
  onClose: () => void;
  onSave: (name: string) => void;
}) {
  const tm = tMusicPage.use();
  const [name, setName] = useState(initial);
  const clean = name.trim();
  return (
    <Form
      onSubmit={() => {
        if (clean) onSave(clean);
      }}
    >
      <TextField
        label={tm.folderName}
        hint={tm.folderLocal}
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={60}
        required
        data-autofocus
        data-testid="music-folder-name"
      />
      <FormActions>
        <Button variant="ghost" onClick={onClose}>
          {t.actions.cancel}
        </Button>
        <Button type="submit" variant="primary" disabled={!clean}>
          {submitLabel}
        </Button>
      </FormActions>
    </Form>
  );
}
