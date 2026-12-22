import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import type { Playlist } from '@/core/connectors/types';
import { randomId } from '@/core/db/util';
import { settingsPath } from '@/core/settings/registry/paths';
import { tMusicPage } from '@/strings.musicPage';
import { tSpotify } from '@/strings.spotify';
import { useUiStore } from '@/stores/ui';
import {
  Button,
  EmptyState,
  ErrorState,
  Icon,
  Segmented,
  SelectField,
  SkeletonRows,
  TextField,
  SectionTitle,
} from '@/ui';
import { addFolder, moveToFolder, renameFolder } from '../folders';
import { readAccount, readAllPlaylists } from '../library';
import {
  isOwn,
  readView,
  selectPlaylists,
  writeView,
  type PlaylistFilter,
  type PlaylistSort,
  type PlaylistView,
} from '../playlistFilter';
import {
  FolderDialog,
  FolderSection,
  TileFolderMenu,
  useFolders,
  type FolderTarget,
} from './Folders';
import { PlaylistDialog } from './PlaylistDialog';
import { Tile } from './Tile';
import type { PlayerApi } from './types';
import styles from '../routes/music.module.css';
import folderStyles from './Folders.module.css';

const CONNECTIONS = settingsPath('verbindungen');

/**
 * The playlists tab: every playlist of the account (own and followed, up to 1000) as cover tiles, with a search over
 * name and description, a filter (Alle / Eigene / Gefolgte) and a sort. A tap opens the playlist; "Neue Playlist" makes
 * one (feature "Playlists bearbeiten"). Folders („Neuer Ordner“, ⋯ on a tile) group playlists above the loose tiles.
 * Filter, sort and folders stay on this device; the names are read on request and kept only while the page is open.
 */
export function PlaylistsView({ api }: { api: PlayerApi }) {
  const tm = tMusicPage.use();
  const tx = tSpotify.use();
  const toast = useUiStore((s) => s.toast);
  const { source, ctx, features } = api.np;
  const canList = features.includes('playlists') && !!source.playlists;
  const canCreate = features.includes('playlistEdit') && !!source.createPlaylist;
  const [lists, setLists] = useState<Playlist[] | 'error' | undefined>();
  // `undefined` while asked, `null` when the account id is not known (the filter then goes: nothing would count as own).
  const [me, setMe] = useState<string | null | undefined>();
  const [view, setView] = useState<PlaylistView>(readView);
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [round, setRound] = useState(0);
  const [folders, updateFolders] = useFolders();
  const [folderTarget, setFolderTarget] = useState<FolderTarget | null>(null);

  useEffect(() => {
    if (!canList) return;
    let alive = true;
    readAllPlaylists(source, ctx).then(
      (l) => alive && setLists(l),
      () => alive && setLists('error'),
    );
    readAccount(source, ctx).then(
      (id) => alive && setMe(id ?? null),
      () => alive && setMe(null),
    );
    return () => {
      alive = false;
    };
  }, [source, ctx, canList, round]);

  const change = (next: Partial<PlaylistView>) => {
    const v = { ...view, ...next };
    setView(v);
    writeView(v);
  };
  const all = useMemo(() => (Array.isArray(lists) ? lists : []), [lists]);
  const shown = useMemo(
    () => selectPlaylists(all, view, query, me ?? undefined),
    [all, view, query, me],
  );
  const narrowed = shown.length !== all.length;
  const byId = useMemo(() => new Map(all.map((p) => [p.id, p])), [all]);
  const shownIds = useMemo(
    () => (narrowed ? new Set(shown.map((p) => p.id)) : null),
    [narrowed, shown],
  );
  // A playlist in a folder is shown there, not again among the tiles.
  const inFolder = useMemo(() => new Set(folders.flatMap((f) => f.playlists)), [folders]);
  const loose = useMemo(() => shown.filter((p) => !inFolder.has(p.id)), [shown, inFolder]);

  const saveFolder = (name: string) => {
    const target = folderTarget;
    setFolderTarget(null);
    if (target?.kind === 'rename') {
      updateFolders((f) => renameFolder(f, target.folder.id, name));
      return;
    }
    const id = randomId();
    updateFolders((f) => addFolder(f, name, id));
    if (target?.playlist) {
      const playlist = target.playlist;
      updateFolders((f) => moveToFolder(f, playlist.id, id));
      toast(tm.movedTo(name.trim()));
    }
  };

  if (!canList)
    return (
      <p className={styles.note}>
        {tm.startNeedsPlaylists} <Link to={CONNECTIONS}>{tx.settings}</Link>
      </p>
    );

  return (
    <section className={styles.lib} aria-labelledby="music-lib-title" data-testid="music-lib">
      <div className={styles.libHead}>
        <div className={styles.libTitle}>
          <SectionTitle id="music-lib-title" className={styles.sectionTitle}>
            {tm.tabPlaylists}
          </SectionTitle>
          {/* The count is announced when search or filter change it (the heading stays the same). */}
          <span className={styles.libCount} role="status" data-testid="music-lib-count">
            {Array.isArray(lists)
              ? narrowed
                ? tm.playlistsShown(shown.length, all.length)
                : tm.playlistsCount(all.length)
              : ''}
          </span>
        </div>
        <div className={folderStyles.headActions}>
          {Array.isArray(lists) && all.length > 0 ? (
            <Button variant="secondary" onClick={() => setFolderTarget({ kind: 'new' })}>
              <Icon name="folder" size={18} />
              {tm.newFolder}
            </Button>
          ) : null}
          {canCreate ? (
            <Button onClick={() => setCreating(true)}>
              <Icon name="plus" size={18} />
              {tm.newPlaylist}
            </Button>
          ) : null}
        </div>
      </div>
      {all.length > 0 ? (
        <div className={styles.libTools}>
          <TextField
            type="search"
            label={tm.playlistsSearch}
            labelHidden
            placeholder={tm.playlistsSearch}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            data-list-search=""
          />
          {me !== null ? (
            <Segmented<PlaylistFilter>
              label={tm.filterLabel}
              value={view.filter}
              options={[
                { value: 'all', label: tm.filterAll },
                { value: 'own', label: tm.filterOwn },
                { value: 'followed', label: tm.filterFollowed },
              ]}
              onChange={(filter) => change({ filter })}
            />
          ) : null}
          <SelectField
            label={tm.sortLabel}
            labelHidden
            value={view.sort}
            onChange={(e) => change({ sort: e.target.value as PlaylistSort })}
          >
            <option value="spotify">{tm.sortSpotify}</option>
            <option value="name">{tm.sortName}</option>
            <option value="count">{tm.sortCount}</option>
          </SelectField>
        </div>
      ) : null}
      {lists === undefined ? (
        <SkeletonRows count={3} />
      ) : lists === 'error' ? (
        <ErrorState title={tx.playlistUnavailable} onRetry={() => setRound((r) => r + 1)} />
      ) : all.length === 0 ? (
        <EmptyState compact title={tm.playlistsNone} />
      ) : shown.length === 0 ? (
        <EmptyState compact title={tm.playlistsNoMatch}>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setQuery('');
              change({ filter: 'all' });
            }}
          >
            {tm.playlistsReset}
          </Button>
        </EmptyState>
      ) : (
        <>
          <FolderSection
            api={api}
            folders={folders}
            update={updateFolders}
            byId={byId}
            shown={shownIds}
            onRename={(folder) => setFolderTarget({ kind: 'rename', folder })}
          />
          {loose.length > 0 ? (
            <ul className={styles.grid} data-testid="music-lib-grid">
              {loose.map((p) => (
                <li key={p.id} className={folderStyles.tileItem}>
                  <Tile
                    api={api}
                    title={p.name}
                    // The count first: on a narrow tile the end of the line is cut off.
                    sub={[
                      p.trackCount !== undefined ? tm.tracks(p.trackCount) : undefined,
                      p.owner && !isOwn(p, me ?? undefined) ? tm.byOwner(p.owner) : undefined,
                      p.collaborative ? tm.shared : undefined,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    cover={p}
                    alt={p.name}
                    onOpen={() =>
                      api.open({ type: 'playlist', id: p.id, name: p.name, back: 'playlists' })
                    }
                  />
                  <TileFolderMenu
                    playlist={p}
                    folders={folders}
                    update={updateFolders}
                    onNewFor={(playlist) =>
                      setFolderTarget({
                        kind: 'new',
                        playlist: { id: playlist.id, name: playlist.name },
                      })
                    }
                  />
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
      <FolderDialog
        target={folderTarget}
        onClose={() => setFolderTarget(null)}
        onSave={saveFolder}
      />
      {!canCreate && Array.isArray(lists) ? (
        // A quiet line under the tiles, not above them: it says once where the switch is, it does not ask.
        <p className={styles.note}>
          {tm.newNeedsEdit} <Link to={CONNECTIONS}>{tx.settings}</Link>
        </p>
      ) : null}
      {canCreate ? (
        <PlaylistDialog
          api={api}
          target={creating ? { kind: 'new' } : null}
          onClose={() => setCreating(false)}
          onDone={(made) => {
            setCreating(false);
            api.open({ type: 'playlist', id: made.id, name: made.name, back: 'playlists' });
          }}
        />
      ) : null}
    </section>
  );
}
