import { useEffect, useState } from 'react';
import type { PlayerDevice, PlayerState } from '@/core/connectors/types';
import { getPlatform } from '@/core/platform';
import { tMusicPage } from '@/strings.musicPage';
import { tSpotify } from '@/strings.spotify';
import { Button, ErrorState, Icon, RowMenu } from '@/ui';
import { formatTimestamp } from '@/core/i18n/format';
import { clock, useProgress } from '../nowPlayingTime';
import { SLEEP_MINUTES, setSleep, sleepEnd, useSleep } from '../sleepTimer';
import { trackUrl } from './TrackList';
import { useSavedTracks } from './useSavedTracks';
import { trackIdOf, type PlayerApi } from './types';
import styles from '../routes/music.module.css';

const REPEAT: Record<NonNullable<PlayerState['repeat']>, NonNullable<PlayerState['repeat']>> = {
  off: 'context',
  context: 'track',
  track: 'off',
};
const OPEN_WEB = 'https://open.spotify.com/';
const OPEN_APP = 'spotify:';

/**
 * What plays and how to steer it, inside the module head: title and artist, a seek bar, the controls, volume and the device the
 * music plays on. Without an active device the head offers a way out instead of a dead end: the devices to play on, the Spotify app,
 * the web player, and the Premium note. Everything is read when the page opens and after each action; nothing is kept.
 */
export function NowPlayer({
  api,
  onRead,
}: {
  api: PlayerApi;
  /** Called once the player's state and devices of a round are back, answered or failed (0b-8: the page waits). */
  onRead?: () => void;
}) {
  const tx = tSpotify.use();
  const tm = tMusicPage.use();
  const { np } = api;
  const { source, ctx, current, canControl } = np;
  const [player, setPlayer] = useState<PlayerState | undefined | 'none'>();
  const [devices, setDevices] = useState<PlayerDevice[]>([]);
  const [menu, setMenu] = useState(false);
  const [extrasMenu, setExtrasMenu] = useState(false);
  const sleep = useSleep();
  const [seekTo, setSeekTo] = useState<number>();
  const [volume, setVolume] = useState<number>();
  const [failed, setFailed] = useState(false);
  const [stateFailed, setStateFailed] = useState(false);
  const id = trackIdOf(current?.trackUrl);
  const hearts = useSavedTracks(np, id ? [id] : []);

  useEffect(() => {
    let alive = true;
    const state = source.state?.(ctx).then(
      (s) => void (alive && setPlayer(s ?? 'none')),
      // A failed read: the rows kept for it go (as before 0b-8); the next round may read it again.
      (e: unknown) => {
        if (alive) setStateFailed(true);
        throw e;
      },
    );
    const list = source.devices?.(ctx).then((d) => void (alive && setDevices(d)));
    // A failure changes nothing on the screen; either way the page may show the player now.
    void Promise.allSettled([state, list]).then(() => alive && onRead?.());
    return () => {
      alive = false;
    };
  }, [source, ctx, current?.title, current?.playing, api.version, onRead]);

  const position = useProgress(
    current?.progressMs,
    current?.durationMs,
    current?.playing ?? false,
    np.readAt,
  );
  const state = player && player !== 'none' ? player : undefined;
  // The player's state is still on its way (`state` answers `undefined` until then; a source without it never asks,
  // and a failed read gives up).
  const unread = player === undefined && !!source.state && !stateFailed;

  async function act(action: () => Promise<void>) {
    setFailed(false);
    if (!(await api.act(action))) setFailed(true);
  }
  const commitSeek = () => {
    if (seekTo !== undefined) void act(() => source.seek!(ctx, seekTo));
    setSeekTo(undefined);
  };
  const commitVolume = () => {
    if (volume !== undefined) void act(() => source.setVolume!(ctx, volume));
    setVolume(undefined);
  };
  const deviceItems = devices.map((d) => ({
    id: d.id,
    label: d.active ? `${d.name} · ${tx.deviceActive}` : tx.deviceSwitch(d.name),
    checked: d.active,
    onSelect: () => void act(() => source.transfer!(ctx, d.id)),
  }));

  // The reading failed and nothing is remembered: say what is missing, never "nothing plays" (QA round 8, O2).
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  const errorCard = np.failed ? (
    <ErrorState
      testId="music-error"
      title={offline ? tm.errorOfflineTitle : tm.errorTitle}
      hint={offline ? tm.errorOfflineHint : tm.errorHint}
      onRetry={() => np.refresh(0)}
    />
  ) : null;
  if (!current && np.failed) {
    return (
      <div className={styles.now} data-testid="music-now">
        {errorCard}
      </div>
    );
  }

  // No active device and nothing playing: the way out.
  if (!current && player === 'none') {
    return (
      <div className={styles.nodev} data-testid="music-nodevice">
        <h2 className={styles.nowTitle}>{tm.nothingTitle}</h2>
        <p className={styles.nowSub}>{tm.noDeviceText}</p>
        <div className={styles.devList} aria-label={tm.devicesTitle}>
          {devices.length === 0 ? <p className={styles.nowSub}>{tm.noDevices}</p> : null}
          {devices.map((d) => (
            <div key={d.id} className={styles.dev}>
              <Icon name="monitor" size={18} />
              <span className={styles.devName}>
                {d.name}
                <span className={styles.devType}>{d.type}</span>
              </span>
              {source.transfer && canControl ? (
                <Button
                  variant="ghost"
                  onClick={() => void act(() => source.transfer!(ctx, d.id))}
                  aria-label={`${tm.playHere}: ${d.name}`}
                >
                  {tm.playHere}
                </Button>
              ) : null}
            </div>
          ))}
        </div>
        <div className={styles.nodevActions}>
          {/* The Android app opens no app scheme (`isOpenableUrl`): there „Im Browser öffnen“ is the one way, and
              the Spotify app claims that address when it is installed. */}
          {getPlatform().kind !== 'android' ? (
            <a
              className={styles.linkButton}
              href={OPEN_APP}
              data-testid="music-open-app"
              onClick={(e) => {
                // The desktop app's window does not follow custom schemes by itself: the platform opens it (scoped grant in the opener capability).
                if (getPlatform().isNative) {
                  e.preventDefault();
                  void getPlatform().app.openUrl(OPEN_APP);
                }
              }}
            >
              <Icon name="external" size={16} />
              {tm.openApp}
            </a>
          ) : null}
          <Button variant="ghost" onClick={() => void getPlatform().app.openUrl(OPEN_WEB)}>
            {tm.openWeb}
          </Button>
        </div>
        {!canControl ? <p className={styles.note}>{tm.premiumNote}</p> : null}
        {failed ? <p className={styles.note}>{tx.playFailed}</p> : null}
      </div>
    );
  }

  return (
    <div className={styles.now} data-testid="music-now">
      {/* A remembered track stays under the card: it may be outdated, the card says why. */}
      {errorCard}
      {current ? (
        <>
          {/* The heart sits beside the title it belongs to, so the controls below stay one row (U51). */}
          <div className={styles.titleRow}>
            <h2 className={styles.nowTitle}>
              {current.trackUrl ? (
                <a href={current.trackUrl} target="_blank" rel="noreferrer noopener">
                  {current.title}
                </a>
              ) : (
                current.title
              )}
            </h2>
            {canControl && id && hearts.canSave ? (
              <button
                type="button"
                className={[styles.heart, hearts.saved[id] ? styles.heartOn : ''].join(' ')}
                aria-pressed={hearts.saved[id] === true}
                aria-label={hearts.saved[id] ? tx.unlike(current.title) : tx.like(current.title)}
                onClick={() => void hearts.toggle(id, !hearts.saved[id])}
              >
                <Icon name="heart" size={18} />
              </button>
            ) : null}
            {current ? (
              // Sleep timer, "In Spotify öffnen" and lyrics in one menu at the end of the title row: the controls keep their rows,
              // and the menu opens to the left inside the head (never under the sidebar).
              <span className={styles.titleMenu}>
                <RowMenu
                  label={tm.extrasMenu}
                  items={[
                    ...(canControl && current.playing
                      ? [
                          ...SLEEP_MINUTES.map((m) => ({
                            id: `m${m}`,
                            group: tm.sleepTitle,
                            label: tm.sleepIn(m),
                            onSelect: () => setSleep(sleepEnd(m)),
                          })),
                          ...(current.durationMs && current.progressMs !== undefined
                            ? [
                                {
                                  id: 'track',
                                  label: tm.sleepTrack,
                                  onSelect: () =>
                                    setSleep(sleepEnd('track', { ...current, readAt: np.readAt })),
                                },
                              ]
                            : []),
                        ]
                      : []),
                    ...(sleep
                      ? [
                          {
                            id: 'off',
                            group: canControl && current.playing ? undefined : tm.sleepTitle,
                            label: tm.sleepOff,
                            onSelect: () => setSleep(undefined),
                          },
                        ]
                      : []),
                    ...(current.trackUrl
                      ? [
                          {
                            id: 'open',
                            group: tm.extrasTrack,
                            label: tx.menuOpen,
                            onSelect: () =>
                              void getPlatform().app.openUrl(id ? trackUrl(id) : current.trackUrl!),
                          },
                        ]
                      : []),
                    {
                      id: 'lyrics',
                      ...(current.trackUrl ? {} : { group: tm.extrasTrack }),
                      label: tm.lyricsMenu,
                      onSelect: () =>
                        void getPlatform().app.openUrl(
                          `https://genius.com/search?q=${encodeURIComponent(
                            [current.artist, current.title].filter(Boolean).join(' '),
                          )}`,
                        ),
                    },
                  ]}
                  open={extrasMenu}
                  onOpenChange={setExtrasMenu}
                />
              </span>
            ) : null}
          </div>
          <p className={styles.nowSub}>
            {[current.artist, current.album].filter(Boolean).join(' · ')}
          </p>
        </>
      ) : !np.firstRead ? (
        // Nothing is remembered and the first reading is not back (a slow device, the frame's hold has ended): the rows of
        // a playing track stay, no "nothing plays" for a moment that the track would then push down by a row and a half.
        <>
          <div className={`${styles.titleRow} ${styles.titlePending}`} aria-hidden="true">
            <h2 className={styles.nowTitle}>{'\u00a0'}</h2>
          </div>
          <p className={styles.nowSub} aria-hidden="true">
            {'\u00a0'}
          </p>
        </>
      ) : (
        <h2 className={styles.nowTitle}>{tx.nothingPlaying}</h2>
      )}
      {state?.device ? (
        <p className={styles.nowMeta}>{tx.onDevice(state.device)}</p>
      ) : unread ? (
        // The device line keeps its place until the player is read (a slow network after the page's hold, 0b-8).
        <p className={styles.nowMeta} aria-hidden="true">
          {'\u00a0'}
        </p>
      ) : null}

      {current && position !== undefined && current.durationMs ? (
        <div className={styles.seek}>
          <span className={styles.time}>{clock(seekTo ?? position)}</span>
          <input
            type="range"
            aria-label={tx.position}
            min={0}
            max={current.durationMs}
            step={1000}
            value={seekTo ?? position}
            disabled={!canControl || !source.seek}
            onChange={(e) => setSeekTo(Number(e.target.value))}
            onPointerUp={commitSeek}
            onKeyUp={commitSeek}
          />
          <span className={styles.time}>{clock(current.durationMs)}</span>
        </div>
      ) : null}

      {canControl ? (
        <div className={styles.controls} role="group" aria-label={tx.controlsLabel}>
          {source.setShuffle ? (
            <Button
              variant="ghost"
              aria-pressed={state?.shuffle === true}
              aria-label={tx.shuffle}
              onClick={() => void act(() => source.setShuffle!(ctx, !(state?.shuffle === true)))}
            >
              <Icon name="shuffle" size={20} />
            </Button>
          ) : null}
          <Button
            variant="ghost"
            aria-label={tx.previous}
            onClick={() => void np.control('previous')}
          >
            <Icon name="skipBack" size={22} />
          </Button>
          <Button
            data-testid="player-toggle"
            onClick={() => void np.control(current?.playing ? 'pause' : 'play')}
          >
            <Icon name={current?.playing ? 'pause' : 'play'} size={20} />
            {current?.playing ? tx.pause : tx.resume}
          </Button>
          <Button variant="ghost" aria-label={tx.next} onClick={() => void np.control('next')}>
            <Icon name="skipForward" size={22} />
          </Button>
          {source.setRepeat ? (
            <Button
              variant="ghost"
              aria-pressed={!!state?.repeat && state.repeat !== 'off'}
              aria-label={tx.repeatMode(
                state?.repeat === 'track'
                  ? tx.repeatTrack
                  : state?.repeat === 'context'
                    ? tx.repeatAll
                    : tx.repeatOff,
              )}
              onClick={() => void act(() => source.setRepeat!(ctx, REPEAT[state?.repeat ?? 'off']))}
            >
              <Icon name={state?.repeat === 'track' ? 'repeatOne' : 'repeat'} size={20} />
            </Button>
          ) : null}
        </div>
      ) : (
        <p className={styles.note}>{tx.controlsNeeded}</p>
      )}

      <div className={styles.nowRow}>
        {canControl && source.setVolume && (state?.volume !== undefined || unread) ? (
          // Until the player is read the slider is there, disabled and hidden from screen readers (no value to say
          // yet), so the row keeps its height (0b-8).
          <label className={styles.volume} aria-hidden={unread || undefined}>
            <Icon name="volume" size={18} />
            <span className="sr-only">{tx.volume}</span>
            <input
              type="range"
              aria-label={tx.volume}
              min={0}
              max={100}
              value={volume ?? state?.volume ?? 0}
              disabled={state?.volume === undefined}
              onChange={(e) => setVolume(Number(e.target.value))}
              onPointerUp={commitVolume}
              onKeyUp={commitVolume}
            />
            <span className={styles.time}>
              {state?.volume === undefined ? '–' : `${volume ?? state.volume} %`}
            </span>
          </label>
        ) : null}
        {canControl && source.transfer && source.devices ? (
          <span className={styles.devices}>
            <Icon name="monitor" size={16} />
            <RowMenu
              label={tx.devices}
              items={
                deviceItems.length > 0
                  ? deviceItems
                  : [{ id: 'none', label: tx.deviceNone, onSelect: () => undefined }]
              }
              open={menu}
              onOpenChange={setMenu}
            />
          </span>
        ) : null}
      </div>
      {sleep ? (
        // Always visible while set, one tap ends it (focus rules: no silent countdown).
        <p className={styles.sleepLine} data-testid="music-sleep">
          <Icon name="moon" size={16} />
          <span>
            {sleep.mode === 'track'
              ? tm.sleepAtTrack(formatTimestamp(sleep.at, { timeStyle: 'short' }))
              : tm.sleepAt(formatTimestamp(sleep.at, { timeStyle: 'short' }))}{' '}
            · {tm.sleepOpenOnly}
          </span>
          <Button
            variant="ghost"
            size="sm"
            aria-label={tm.sleepOff}
            onClick={() => setSleep(undefined)}
          >
            {tm.sleepEnd}
          </Button>
        </p>
      ) : null}
      {failed ? <p className={styles.note}>{tx.playFailed}</p> : null}
    </div>
  );
}
