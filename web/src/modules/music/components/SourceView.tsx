import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  ConnectorError,
  type ArtistPage,
  type MediaItem,
  type PlayerQueue,
  type SearchResult,
  type Tracklist,
} from '@/core/connectors/types';
import { readHidden, setHidden, type HiddenTracks } from '@/core/connectors/hiddenTracks';
import { settingsPath } from '@/core/settings/registry/paths';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { tMusicPage } from '@/strings.musicPage';
import { tSpotify } from '@/strings.spotify';
import type { CoverImage } from '@/core/connectors/coverUrl';
import type { ConnectorContext } from '@/core/connectors/types';
import { Button, ErrorState, Icon, TextField } from '@/ui';
import {
  canEdit,
  canRename,
  changedAlbums,
  changedFollows,
  changedPlaylists,
  readAccount,
} from '../library';
import { COVER_PX } from '../useCover';
import { Cover } from './Cover';
import { useAddToPlaylist } from './AddToPlaylist';
import { PlaylistDialog, type PlaylistTarget } from './PlaylistDialog';
import { PlaylistsView } from './PlaylistsView';
import { AlbumsView } from './AlbumsView';
import { BackButton } from './Back';
import { FollowButton } from './FollowButton';
import { Tile } from './Tile';
import { TrackList } from './TrackList';
import { useSavedTracks } from './useSavedTracks';
import { viewKey, type Back, type PlayerApi, type View } from './types';
import styles from './Spotify.module.css';
import grid from '../routes/music.module.css';

const CONNECTIONS = settingsPath('verbindungen');

type Load<T> =
  { state: 'loading' } | { state: 'error'; retry?: () => void } | { state: 'ready'; value: T };

/**
 * Reads once per `key` while mounted; the value is kept only as long as the view is shown. A failed read offers
 * `retry` (the error card's "Erneut versuchen", QA round 8 O2), which reads the same key again.
 */
function useLoad<T>(read: (() => Promise<T>) | undefined, key: string): Load<T> {
  const [load, setLoad] = useState<{ key: string; result: Load<T> }>();
  const [round, setRound] = useState(0);
  const roundKey = `${key}#${round}`;
  useEffect(() => {
    if (!read) return;
    let alive = true;
    read()
      .then((value) => alive && setLoad({ key: roundKey, result: { state: 'ready', value } }))
      .catch(
        () =>
          alive &&
          setLoad({
            key: roundKey,
            result: { state: 'error', retry: () => setRound((r) => r + 1) },
          }),
      );
    return () => {
      alive = false;
    };
    // `read` is rebuilt every render; the key (and a retry's round) says when to read again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roundKey]);
  return load && load.key === roundKey ? load.result : { state: 'loading' };
}

/** A list or search that could not be read: the shared error card with what is missing and "Erneut versuchen". */
function LoadFailed({ title, onRetry }: { title: string; onRetry?: () => void }) {
  const tm = tMusicPage.use();
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  return (
    <ErrorState
      testId="music-list-error"
      title={title}
      hint={offline ? tm.errorOfflineHint : tm.errorHint}
      onRetry={onRetry}
    />
  );
}

function Reconnect({ text }: { text: string }) {
  const tx = tSpotify.use();
  return (
    <p className={styles.note}>
      {text} <Link to={CONNECTIONS}>{tx.settings}</Link>
    </p>
  );
}

/** A heart column for lists of songs: shared by every list view. */
function useHearts(api: PlayerApi, items: readonly MediaItem[]) {
  const tx = tSpotify.use();
  const { canSave, saved, toggle, problem } = useSavedTracks(
    api.np,
    items.map((i) => i.id),
  );
  const note =
    problem === 'reconnect' ? (
      <Reconnect text={tx.likeNeedsReconnect} />
    ) : problem === 'failed' ? (
      <p className={styles.note}>{tx.likeFailed}</p>
    ) : null;
  return {
    saved,
    note,
    onToggleSave: canSave ? (item: MediaItem, on: boolean) => void toggle(item.id, on) : undefined,
  };
}

function useQueueAction(api: PlayerApi) {
  const tx = tSpotify.use();
  const toast = useUiStore((s) => s.toast);
  const { source, ctx } = api.np;
  if (!source.addToQueue || !api.np.canControl) return undefined;
  return (item: MediaItem) =>
    void api.act(() => source.addToQueue!(ctx, item.id)).then((ok) => ok && toast(tx.queued));
}

/** "Zu <Künstler>" in a song's menu: opens the artist page (only for songs that name their artist's id). */
function useArtistAction(api: PlayerApi, back?: Back) {
  if (!api.np.source.artist) return undefined;
  return (item: MediaItem) =>
    item.artistId
      ? api.open({ type: 'artist', id: item.artistId, name: item.subtitle ?? '', back })
      : undefined;
}

/** A plain list of songs (saved, recent): a tap plays the song and the rest of the list after it. */
function SongList({
  api,
  items,
  empty,
  back,
  hideArtist,
}: {
  api: PlayerApi;
  items: readonly MediaItem[];
  empty: string;
  /** Where "Zurück" leads from an artist page opened from here. */
  back?: Back;
  /** On an artist page: no "Zu <Künstler>" (it would lead to the page that is open). */
  hideArtist?: boolean;
}) {
  const hearts = useHearts(api, items);
  const queue = useQueueAction(api);
  const add = useAddToPlaylist(api);
  const toArtist = useArtistAction(api, back);
  const artist = hideArtist ? undefined : toArtist;
  if (items.length === 0) return <p className={styles.note}>{empty}</p>;
  return (
    <>
      {hearts.note}
      {add.dialog}
      <TrackList
        ctx={api.np.ctx}
        items={items}
        playingId={api.playingId}
        onPlay={(i) => void api.playFromList(i, items)}
        onQueue={queue}
        onArtist={artist}
        onAddToPlaylist={add.onAdd}
        saved={hearts.saved}
        onToggleSave={hearts.onToggleSave}
      />
    </>
  );
}

function ListHeader({
  title,
  sub,
  about,
  focusTitle = false,
  ctx,
  cover,
  children,
}: {
  title: string;
  sub?: string;
  /** A playlist's description (plain text). */
  about?: string;
  /** The list was opened by a tap: focus moves to its title, so a screen reader and the keyboard start there. */
  focusTitle?: boolean;
  ctx?: ConnectorContext;
  cover?: { coverUrl?: string; covers?: CoverImage[] };
  children?: React.ReactNode;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusTitle) titleRef.current?.focus();
  }, [focusTitle]);
  return (
    <header className={styles.header}>
      <Cover
        ctx={ctx}
        item={cover}
        px={COVER_PX.head}
        alt={title}
        className={styles.headCover}
        icon={36}
        testId="music-list-cover"
      />
      <div className={styles.headText}>
        <h3 className={styles.headTitle} ref={titleRef} tabIndex={focusTitle ? -1 : undefined}>
          {title}
        </h3>
        {sub ? <p className={styles.headSub}>{sub}</p> : null}
        {about ? (
          <p className={styles.headAbout} data-testid="music-list-about">
            {about}
          </p>
        ) : null}
        {children}
      </div>
    </header>
  );
}

/** A playlist or an album: header with play / shuffle, then every song. Songs can be hidden here. */
function ContentView({
  api,
  view,
}: {
  api: PlayerApi;
  view: Extract<View, { type: 'playlist' | 'album' }>;
}) {
  const tx = tSpotify.use();
  const tm = tMusicPage.use();
  const toast = useUiStore((s) => s.toast);
  const { source, ctx, canControl, features } = api.np;
  const list = useLoad<Tracklist>(
    source.tracks ? () => source.tracks!(ctx, view.type, view.id) : undefined,
    viewKey(view),
  );
  const [me, setMe] = useState<string | undefined>();
  useEffect(() => {
    if (view.type !== 'playlist' || !features.includes('playlistEdit')) return;
    let alive = true;
    readAccount(source, ctx).then(
      (id) => alive && setMe(id),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [view.type, features, source, ctx]);
  // Edits made here, shown at once (Spotify takes a moment to report them back).
  const [edited, setEdited] = useState<{ name: string; description?: string }>();
  const [editing, setEditing] = useState<PlaylistTarget | null>(null);
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  // Albums: saved in the library? (`undefined` = not known, no heart then)
  const canSaveAlbum =
    view.type === 'album' &&
    features.includes('library') &&
    !!source.albumsSaved &&
    !!source.saveAlbums;
  const [albumSaved, setAlbumSaved] = useState<boolean>();
  useEffect(() => {
    if (!canSaveAlbum) return;
    let alive = true;
    source.albumsSaved!(ctx, [view.id]).then(
      ([on]) => alive && setAlbumSaved(on === true),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [canSaveAlbum, source, ctx, view.id]);
  const [albumBusy, setAlbumBusy] = useState(false);
  const toggleAlbum = (on: boolean) => {
    setAlbumSaved(on);
    setAlbumBusy(true);
    // The albums tab reads afresh once Spotify has the change (a read before the answer would keep the old list).
    source.saveAlbums!(ctx, [view.id], on)
      .then(changedAlbums)
      .catch(() => {
        setAlbumSaved(!on);
        toast(on ? tm.albumSaveFailed : tm.albumRemoveFailed);
      })
      .finally(() => setAlbumBusy(false));
  };
  const artist = useArtistAction(api);
  const [hiddenAll, setHiddenAll] = useState<HiddenTracks>(readHidden);
  const [showHidden, setShowHidden] = useState(false);
  const hiddenIds = new Set(hiddenAll[view.id] ?? []);
  const items = list.state === 'ready' ? list.value.items.filter((i) => !removed.has(i.id)) : [];
  const hearts = useHearts(api, items);
  const queue = useQueueAction(api);
  const add = useAddToPlaylist(api);
  const visible = items.filter((i) => !hiddenIds.has(i.id));
  const hiddenHere = items.length - visible.length;

  const hide = (item: MediaItem, on: boolean) => setHiddenAll(setHidden(view.id, item.id, on));

  // Nothing hidden: the playlist itself plays (and goes on beyond the 200 shown). Otherwise the visible
  // songs are the list, so the hidden ones are skipped.
  const playAll = (shuffle: boolean) =>
    void api.act(async () => {
      if (shuffle && source.setShuffle) await source.setShuffle(ctx, true);
      if (hiddenHere === 0 && source.play) {
        await source.play(ctx, { kind: view.type, id: view.id, name: view.name });
      } else if (source.play && visible[0]) {
        await source.play(ctx, visible[0], visible);
      }
    });

  const playOne = (item: MediaItem) => {
    if (hiddenHere === 0 && source.playFrom)
      void api.act(() => source.playFrom!(ctx, { kind: view.type, id: view.id }, item.id));
    else void api.playFromList(item, visible);
  };

  const back = <BackButton api={api} back={view.back} />;
  if (list.state === 'loading')
    return (
      <>
        {back}
        <p className={styles.note}>{tx.loading}</p>
      </>
    );
  if (list.state === 'error')
    return (
      <>
        {back}
        <LoadFailed title={tx.listFailed} onRetry={list.retry} />
      </>
    );
  const { value } = list;
  const name = edited?.name ?? (value.name || view.name);
  const about = edited ? edited.description : value.description;
  // Changing the playlist: the feature "Playlists bearbeiten" and a playlist this account may change (own or shared).
  const editable =
    view.type === 'playlist' && features.includes('playlistEdit') && canEdit(value, me);
  const renamable = editable && canRename(value, me);
  // Someone else's playlist (found in the search, or one you follow): follow or unfollow it ("Playlists bearbeiten").
  const followable =
    view.type === 'playlist' &&
    features.includes('playlistEdit') &&
    !!source.playlistFollowed &&
    !!source.followPlaylist &&
    me !== undefined &&
    value.ownerId !== undefined &&
    value.ownerId !== me;
  // Spotify removes a song every time it is in the playlist, and "Rückgängig" can put back one: a song that is in
  // there twice is not offered for removal.
  const counts = new Map<string, number>();
  for (const i of value.items) counts.set(i.id, (counts.get(i.id) ?? 0) + 1);
  const once = new Set([...counts].filter(([, n]) => n === 1).map(([id]) => id));

  /** Removes a song from the playlist on Spotify (every time it is in there), with "Rückgängig" that puts it back. */
  const remove = (item: MediaItem) => {
    setRemoved((r) => new Set(r).add(item.id));
    const putBack = () => setRemoved((r) => new Set([...r].filter((x) => x !== item.id)));
    source.removeFromPlaylist!(ctx, view.id, [item.id]).then(
      () => {
        changedPlaylists();
        toast(tm.removed(item.name), {
          label: t.ui.undo,
          run: () => {
            putBack();
            source.addToPlaylist!(ctx, view.id, [item.id], item.position).then(
              changedPlaylists,
              () => {
                setRemoved((r) => new Set(r).add(item.id));
                toast(tm.restoreFailed);
              },
            );
          },
        });
      },
      () => {
        putBack();
        toast(tm.removeFailed);
      },
    );
  };
  return (
    <>
      {back}
      <ListHeader
        title={name}
        sub={[
          value.subtitle,
          tx.tracksCount(Math.max(0, (value.total ?? items.length) - removed.size)),
        ]
          .filter(Boolean)
          .join(' · ')}
        about={about}
        focusTitle
        ctx={ctx}
        cover={value}
      >
        {canControl || (renamable && source.editPlaylist) || followable ? (
          <div className={styles.headActions}>
            {canControl ? (
              <Button onClick={() => playAll(false)} disabled={visible.length === 0}>
                <Icon name="play" size={18} />
                {tx.playAll}
              </Button>
            ) : null}
            {canControl && source.setShuffle ? (
              <Button variant="ghost" onClick={() => playAll(true)} disabled={visible.length === 0}>
                <Icon name="shuffle" size={18} />
                {tx.shuffleAll}
              </Button>
            ) : null}
            {renamable && source.editPlaylist ? (
              <Button
                variant="ghost"
                aria-label={tm.editFor(name)}
                onClick={() => setEditing({ kind: 'edit', id: view.id, name, description: about })}
              >
                <Icon name="edit" size={18} />
                {tm.edit}
              </Button>
            ) : null}
            {followable ? (
              <FollowButton
                id={view.id}
                name={name}
                read={() => source.playlistFollowed!(ctx, view.id)}
                write={(on) => source.followPlaylist!(ctx, view.id, on)}
                onChanged={changedPlaylists}
              />
            ) : null}
          </div>
        ) : null}
        {view.type === 'album' && (value.artistId || albumSaved !== undefined) ? (
          <div className={styles.headActions}>
            {value.artistId && source.artist ? (
              <Button
                variant="ghost"
                onClick={() =>
                  api.open({
                    type: 'artist',
                    id: value.artistId!,
                    name: value.subtitle ?? '',
                  })
                }
              >
                <Icon name="mic" size={18} />
                {tm.artistOf(value.subtitle ?? '')}
              </Button>
            ) : null}
            {albumSaved !== undefined ? (
              <Button
                variant="ghost"
                aria-pressed={albumSaved}
                aria-label={albumSaved ? tm.albumUnsaveFor(name) : tm.albumSaveFor(name)}
                disabled={albumBusy}
                onClick={() => toggleAlbum(!albumSaved)}
                data-testid="music-album-save"
              >
                <span className={albumSaved ? styles.heartOn : undefined}>
                  <Icon name="heart" size={18} />
                </span>
                {albumSaved ? tm.albumSaved : tm.albumSave}
              </Button>
            ) : null}
          </div>
        ) : null}
        {view.type === 'playlist' && hiddenHere > 0 ? (
          <p className={styles.note}>
            {tx.hiddenCount(hiddenHere)} ·{' '}
            <button
              type="button"
              className={styles.linkButton}
              onClick={() => setShowHidden((v) => !v)}
            >
              {showHidden ? tx.hideHidden : tx.showHidden}
            </button>
          </p>
        ) : null}
      </ListHeader>
      {hearts.note}
      {add.dialog}
      {value.total !== undefined && value.total > items.length ? (
        <p className={styles.note}>{tx.tracksShown(items.length, value.total)}</p>
      ) : null}
      <TrackList
        ctx={api.np.ctx}
        items={items}
        playingId={api.playingId}
        onPlay={playOne}
        onQueue={queue}
        onAddToPlaylist={add.onAdd}
        onArtist={artist}
        onRemove={
          editable && source.removeFromPlaylist && source.addToPlaylist ? remove : undefined
        }
        removable={once}
        saved={hearts.saved}
        onToggleSave={hearts.onToggleSave}
        hidden={view.type === 'playlist' ? hiddenIds : undefined}
        onHide={view.type === 'playlist' ? (i) => hide(i, true) : undefined}
        onUnhide={view.type === 'playlist' ? (i) => hide(i, false) : undefined}
        showHidden={showHidden}
      />
      {view.type === 'playlist' ? <p className={styles.note}>{tx.hiddenNote}</p> : null}
      {renamable ? (
        <PlaylistDialog
          api={api}
          target={editing}
          onClose={() => setEditing(null)}
          onDone={(saved) => {
            setEditing(null);
            setEdited({ name: saved.name, description: saved.description });
            changedPlaylists();
          }}
        />
      ) : null}
    </>
  );
}

/** An artist page: picture and name, "Abspielen", the most played songs and the albums as tiles. */
function ArtistView({ api, view }: { api: PlayerApi; view: Extract<View, { type: 'artist' }> }) {
  const tx = tSpotify.use();
  const tm = tMusicPage.use();
  const { source, ctx, canControl, features } = api.np;
  const canFollow =
    features.includes('follow') && !!source.artistsFollowed && !!source.followArtists;
  const page = useLoad<ArtistPage>(
    source.artist ? () => source.artist!(ctx, view.id) : undefined,
    viewKey(view),
  );
  const back = <BackButton api={api} back={view.back} />;
  if (page.state === 'loading')
    return (
      <>
        {back}
        <p className={styles.note}>{tx.loading}</p>
      </>
    );
  if (page.state === 'error')
    return (
      <>
        {back}
        <LoadFailed title={tx.listFailed} onRetry={page.retry} />
      </>
    );
  const { value } = page;
  const name = value.name || view.name;
  const here: Back = { artist: view.id, name };
  return (
    <>
      {back}
      <ListHeader title={name} focusTitle ctx={ctx} cover={value}>
        {(canControl && source.play) || canFollow ? (
          <div className={styles.headActions}>
            {canControl && source.play ? (
              <Button
                onClick={() =>
                  void api.act(() => source.play!(ctx, { kind: 'artist', id: view.id, name }))
                }
              >
                <Icon name="play" size={18} />
                {tm.playArtist}
              </Button>
            ) : null}
            {canFollow ? (
              <FollowButton
                id={view.id}
                name={name}
                read={() => source.artistsFollowed!(ctx, [view.id]).then(([on]) => on === true)}
                write={(on) => source.followArtists!(ctx, [view.id], on)}
                onChanged={changedFollows}
              />
            ) : null}
          </div>
        ) : null}
      </ListHeader>
      <h3 className={styles.sub}>{tm.artistTop}</h3>
      {value.top.length === 0 ? (
        <p className={styles.note}>{tm.artistTopNone}</p>
      ) : (
        <SongList api={api} items={value.top} empty="" back={here} hideArtist />
      )}
      <h3 className={styles.sub}>{tm.artistAlbums}</h3>
      {value.albums.length === 0 ? (
        <p className={styles.note}>{tm.artistAlbumsNone}</p>
      ) : (
        <ul className={grid.grid} data-testid="music-artist-albums">
          {value.albums.map((a) => (
            <li key={a.id}>
              <Tile
                api={api}
                title={a.name}
                cover={a}
                alt={a.name}
                onOpen={() => api.open({ type: 'album', id: a.id, name: a.name, back: here })}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function QueueView({ api }: { api: PlayerApi }) {
  const tx = tSpotify.use();
  const { source, ctx } = api.np;
  const q = useLoad<PlayerQueue>(
    source.queue ? () => source.queue!(ctx) : undefined,
    `queue:${api.version}`,
  );
  if (q.state === 'loading') return <p className={styles.note}>{tx.loading}</p>;
  if (q.state === 'error') return <LoadFailed title={tx.listFailed} onRetry={q.retry} />;
  return (
    <>
      <h3 className={styles.sub}>{tx.queueNow}</h3>
      {q.value.current ? (
        <TrackList
          ctx={ctx}
          items={[q.value.current]}
          playingId={api.playingId}
          onPlay={() => undefined}
        />
      ) : (
        <p className={styles.note}>{tx.nothingPlaying}</p>
      )}
      <h3 className={styles.sub}>{tx.queueNext}</h3>
      <p className={styles.note}>{tx.queueNote}</p>
      {q.value.next.length === 0 ? (
        <p className={styles.note}>{tx.queueEmpty}</p>
      ) : (
        <SongList api={api} items={q.value.next} empty={tx.queueEmpty} />
      )}
    </>
  );
}

function SearchView({ api }: { api: PlayerApi }) {
  const tx = tSpotify.use();
  const tm = tMusicPage.use();
  const { source, ctx } = api.np;
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Load<SearchResult> | undefined>();

  async function run(e?: React.FormEvent) {
    e?.preventDefault();
    if (!source.search || query.trim().length < 2) return;
    setResults({ state: 'loading' });
    try {
      setResults({ state: 'ready', value: await source.search(ctx, query) });
    } catch (err) {
      if (err instanceof ConnectorError && err.code === 'expired')
        await api.np.run(() => Promise.reject(err));
      setResults({ state: 'error' });
    }
  }

  const found = results?.state === 'ready' ? results.value : undefined;
  return (
    <div className={styles.search}>
      <form className={styles.searchForm} onSubmit={(e) => void run(e)}>
        <TextField
          label={tx.searchLabel}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          enterKeyHint="search"
        />
        <Button type="submit" disabled={query.trim().length < 2}>
          <Icon name="search" size={18} />
          {tx.searchButton}
        </Button>
      </form>
      <p className={styles.note}>{tx.searchPrivacy}</p>
      {results?.state === 'loading' ? <p className={styles.note}>{tx.searching}</p> : null}
      {results?.state === 'error' ? (
        <LoadFailed title={tx.searchFailed} onRetry={() => void run()} />
      ) : null}
      {found ? (
        found.tracks.length +
          found.playlists.length +
          found.albums.length +
          (found.artists?.length ?? 0) ===
        0 ? (
          <p className={styles.note}>{tx.noResults}</p>
        ) : (
          <div data-testid="spotify-results">
            {found.tracks.length > 0 ? (
              <section>
                <h3 className={styles.sub}>{tx.groupTracks}</h3>
                <SongList api={api} items={found.tracks} empty="" />
              </section>
            ) : null}
            {(
              [
                [tm.groupArtists, found.artists ?? [], 'artist'],
                [tx.groupPlaylists, found.playlists, 'playlist'],
                [tx.groupAlbums, found.albums, 'album'],
              ] as const
            ).map(([label, items, type]) =>
              items.length > 0 ? (
                <section key={label}>
                  <h3 className={styles.sub}>{label}</h3>
                  <ul className={styles.plain}>
                    {items.map((i) => (
                      <li key={i.id}>
                        <button
                          type="button"
                          className={styles.navItem}
                          onClick={() => api.open({ type, id: i.id, name: i.name })}
                        >
                          <Cover
                            ctx={ctx}
                            item={i}
                            px={COVER_PX.row}
                            alt={i.name}
                            className={styles.rowCover}
                            icon={16}
                          />
                          <span className={styles.navName}>{i.name}</span>
                          {i.subtitle ? (
                            <span className={styles.trackSub}>{i.subtitle}</span>
                          ) : null}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null,
            )}
          </div>
        )
      ) : null}
    </div>
  );
}

/** The main pane of the player: one list at a time, picked in the library on the left. */
export function SourceView({ api, view }: { api: PlayerApi; view: View }) {
  const tx = tSpotify.use();
  const { source, ctx, features } = api.np;
  const liked = useLoad<MediaItem[]>(
    view.type === 'liked' && source.likedSongs && features.includes('library')
      ? () => source.likedSongs!(ctx)
      : undefined,
    `liked:${api.version}`,
  );
  const recent = useLoad<MediaItem[]>(
    view.type === 'recent' && source.recent && features.includes('history')
      ? () => source.recent!(ctx)
      : undefined,
    `recent:${api.version}`,
  );

  if (view.type === 'playlist' || view.type === 'album')
    return <ContentView key={viewKey(view)} api={api} view={view} />;
  if (view.type === 'queue') return <QueueView api={api} />;
  if (view.type === 'playlists') return <PlaylistsView api={api} />;
  if (view.type === 'albums') return <AlbumsView api={api} />;
  if (view.type === 'artist') return <ArtistView key={viewKey(view)} api={api} view={view} />;
  if (view.type === 'search') return <SearchView api={api} />;
  if (view.type === 'liked') {
    if (!features.includes('library')) return <Reconnect text={tx.libraryReconnect} />;
    return (
      <>
        <ListHeader title={tx.tabLiked} />
        {liked.state === 'loading' ? (
          <p className={styles.note}>{tx.loading}</p>
        ) : liked.state === 'error' ? (
          <LoadFailed title={tx.listFailed} onRetry={liked.retry} />
        ) : (
          <SongList api={api} items={liked.value} empty={tx.likedNone} />
        )}
      </>
    );
  }
  if (!features.includes('history')) return <Reconnect text={tx.historyReconnect} />;
  return (
    <>
      {view.type === 'recent' ? <BackButton api={api} back={view.back} /> : null}
      <ListHeader title={tx.navRecent} />
      {recent.state === 'loading' ? (
        <p className={styles.note}>{tx.loading}</p>
      ) : recent.state === 'error' ? (
        <LoadFailed title={tx.listFailed} onRetry={recent.retry} />
      ) : (
        <SongList api={api} items={recent.value} empty={tx.recentNone} />
      )}
    </>
  );
}
