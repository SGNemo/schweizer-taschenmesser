import { useEffect, useId, useRef, useState } from 'react';
import { formatBytes, formatNumber } from '@/core/i18n/format';
import { requireNotice } from '@/core/legal/notices';
import { getPlatform } from '@/core/platform';
import type { TorrentInfo } from '@/core/platform/torrent';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import {
  Button,
  HelpHint,
  Icon,
  IconButton,
  LeadPlate,
  Switch,
  type MetaChip,
  SectionTitle,
} from '@/ui';
import type { IconName } from '@/ui/icons';
import { useDevicePrefs } from '../devicePrefs';
import { percent } from '../lib/format';
import { FileTile, type TileTone } from '../components/FileTile';
import type { FileDetailContent } from '../components/FileDetail';
import tileStyles from '../components/FileTile.module.css';
import { kindOf } from '../components/fileKind';
import type { DownloadsPrefs } from '../settings';
import {
  clearStopped,
  markStopped,
  resetTorrents,
  useTorrents,
  watchTorrents,
} from '../torrentStore';
import { AddTorrentDialog } from './AddTorrentDialog';
import { DownloadsEmpty } from '../components/DownloadsEmpty';
import styles from './DownloadsPage.module.css';
import { TorrentIp } from './TorrentIp';
import { tDownloads } from '@/strings.downloads';

type Status = 'starting' | 'ready' | 'failed';

/** The BitTorrent state tile's id: the empty Eingang's „Zum Schalter“ leads here. */
export const TORRENT_TILE_ID = 'downloads-torrent';

/** A magnet link or `.torrent` file path that arrived from outside (OS association, browser). */
export interface TorrentIncoming {
  kind: 'magnet' | 'file';
  value: string;
}

/** Recognises the two things the torrent part takes; anything else is a plain download address. */
export function asTorrentSource(value: string): TorrentIncoming | null {
  const v = value.trim();
  if (/^magnet:\?/i.test(v)) return { kind: 'magnet', value: v };
  if (/\.torrent$/i.test(v) && !/^[a-z][a-z0-9+.-]*:\/\//i.test(v))
    return { kind: 'file', value: v };
  return null;
}

/**
 * The BitTorrent part of the Downloads page: one state tile with its switch (P8), then the torrents as file tiles.
 * Off until the user switches it on (after the notice); network and Windows settings fold away below the tiles.
 */
export function TorrentSection({
  prefs,
  incoming,
  onIncomingHandled,
  currentId,
  onOpen,
  onDeleteData,
}: {
  prefs: DownloadsPrefs;
  incoming: TorrentIncoming | null;
  onIncomingHandled: () => void;
  /** The torrent whose detail is open, if any. */
  currentId: number | null;
  onOpen: (id: number) => void;
  /** "Mit Dateien löschen": the page asks first. */
  onDeleteData: (torrent: TorrentInfo) => void;
}) {
  const platform = getPlatform().torrent;
  // on/off, DHT, UPnP and the folder: this PC only (DL10)
  const [device, setDevice] = useDevicePrefs();
  const torrents = useTorrents((s) => s.torrents);
  const stopped = useTorrents((s) => s.stopped);
  const [status, setStatus] = useState<Status>('starting');
  const hintId = useId();
  const [adding, setAdding] = useState(false);
  // What the dialog starts with; it only pre-fills, the user still reviews the files and confirms.
  const [initial, setInitial] = useState<TorrentIncoming | null>(null);
  const [launchRegistered, setLaunchRegistered] = useState(false);

  const limits = {
    uploadKb: prefs.torrentUpKb,
    downloadKb: prefs.torrentDownKb,
    seedRatio: prefs.seedRatio,
    seedMinutes: prefs.seedMinutes,
  };
  const limitKey = JSON.stringify(limits);
  const { dht, upnp } = device;
  // Stopped outside the page (the tray's „Torrent läuft – beenden“, closing into the tray while
  // idle): the page says so and waits for a click; a deliberate stop is not undone by itself.
  // a click asked for the engine: the next configure ends a stop made outside the page
  const resume = useRef(false);
  useEffect(() => {
    if (!device.torrent || !platform.onStopped) return;
    return platform.onStopped(() => {
      setAdding(false);
      setStatus('starting');
      markStopped();
    });
  }, [platform, device.torrent]);

  // The engine starts only after the notice was confirmed; limits apply as soon as they change.
  useEffect(() => {
    if (!device.torrent || !platform.supported || stopped) return;
    let alive = true;
    void (async () => {
      try {
        // Inside the try (it does not reject today): nothing on the way to the engine leaves a lasting „startet“.
        await requireNotice('downloads-torrent');
        const asked = resume.current;
        resume.current = false;
        await platform.configure({
          dht,
          upnp,
          ...(JSON.parse(limitKey) as typeof limits),
          resume: asked,
        });
        if (!alive) return;
        watchTorrents();
        setStatus('ready');
      } catch (e) {
        if (!alive) return;
        // stopped in the tray while this page was away: wait for a click
        if ((e instanceof Error ? e.message : String(e)) === 'stopped') markStopped();
        else setStatus('failed');
      }
    })();
    return () => {
      alive = false;
    };
  }, [platform, device.torrent, dht, upnp, limitKey, stopped]);

  // Something arrived from outside: once the engine is up, the add dialog opens with it.
  useEffect(() => {
    if (!incoming || !device.torrent) return;
    // a link the user opened is the wish to use BitTorrent: a stop from the tray ends here
    if (stopped) {
      queueMicrotask(() => {
        setStatus('starting');
        resume.current = true;
        clearStopped();
      });
      return;
    }
    if (status !== 'ready') return;
    queueMicrotask(() => {
      setInitial(incoming);
      setAdding(true);
      onIncomingHandled();
    });
  }, [incoming, device.torrent, status, stopped, onIncomingHandled]);

  const launch = getPlatform().launch;
  useEffect(() => {
    if (!launch.supported || !device.torrent) return;
    void launch.isRegistered().then(setLaunchRegistered, () => undefined);
  }, [launch, device.torrent]);

  async function toggleAssociation() {
    try {
      await launch.setRegistered(!launchRegistered);
      setLaunchRegistered(!launchRegistered);
      useUiStore
        .getState()
        .toast(
          launchRegistered ? t.downloads.torrent.launch.removed : t.downloads.torrent.launch.done,
        );
    } catch {
      useUiStore.getState().toast(t.downloads.torrent.launch.failed);
    }
  }

  if (!platform.supported) return null;

  async function turnOn() {
    await requireNotice('downloads-torrent');
    resume.current = true;
    clearStopped();
    setDevice({ torrent: true });
  }

  async function turnOff() {
    await platform.stop().catch(() => undefined);
    resetTorrents();
    setStatus('starting');
    setDevice({ torrent: false });
  }

  // DHT and UPnP are read when the engine starts: a change restarts it with the new value.
  async function setNetwork(patch: { dht?: boolean; upnp?: boolean }) {
    await platform.stop().catch(() => undefined);
    resetTorrents();
    setStatus('starting');
    resume.current = true;
    clearStopped();
    setDevice(patch);
  }

  const on = device.torrent;
  const state: StateWord = !on
    ? 'off'
    : stopped
      ? 'stopped'
      : status === 'failed'
        ? 'failed'
        : status === 'ready'
          ? 'ready'
          : 'starting';
  const list = on ? (torrents ?? []) : [];
  const downBps = list.reduce((sum, x) => sum + x.downBps, 0);
  const upBps = list.reduce((sum, x) => sum + x.upBps, 0);

  return (
    <section className={styles.torrent} aria-labelledby={`${hintId}-title`}>
      {/* The state tile: what BitTorrent is doing on this PC, its switch and its one action (P8). */}
      <div
        id={TORRENT_TILE_ID}
        className={styles.status}
        data-state={state}
        data-testid="torrent-status"
      >
        <div className={styles.statusHead}>
          <LeadPlate icon="network" />
          <div className={styles.statusTitle}>
            <span className={styles.titleRow}>
              <SectionTitle id={`${hintId}-title`}>{t.downloads.torrent.title}</SectionTitle>
              <HelpHint
                text={on ? t.downloads.torrent.intro : t.downloads.torrent.off.body}
                label={tDownloads.torrentTile.help(t.downloads.torrent.title)}
              />
            </span>
            <span className={styles.stateChip} data-state={state}>
              <Icon name={STATE_ICON[state]} size={14} />
              <span>{tDownloads.torrentTile[state]}</span>
            </span>
          </div>
          <Switch
            label={tDownloads.torrentTile.switch}
            labelHidden
            checked={on}
            onChange={(next) => void (next ? turnOn() : turnOff())}
          />
        </div>
        <p className={styles.statusLine}>
          {on ? t.downloads.torrent.hint : tDownloads.torrentTile.offLine}
        </p>
        {incoming && !on ? <p role="status">{t.downloads.torrent.launch.pendingOff}</p> : null}
        {state === 'ready' && list.length > 0 ? (
          <dl className={styles.figures}>
            <div>
              <dt>{tDownloads.torrentTile.down}</dt>
              <dd>
                <Icon name="download" size={18} />
                {tDownloads.row.speed(formatBytes(downBps))}
              </dd>
            </div>
            <div>
              <dt>{tDownloads.torrentTile.up}</dt>
              <dd>
                <Icon name="upload" size={18} />
                {tDownloads.row.speed(formatBytes(upBps))}
              </dd>
            </div>
            <div>
              <dt>{tDownloads.torrentTile.count(list.length)}</dt>
              <dd>{formatNumber(list.length)}</dd>
            </div>
          </dl>
        ) : null}
        {/* the chip already says it; the sentence is for the screen reader's announcement */}
        {state === 'starting' ? (
          <p role="status" className="sr-only">
            {t.downloads.torrent.starting}
          </p>
        ) : null}
        {state === 'stopped' ? (
          <p role="status" className={styles.hint}>
            {t.downloads.torrent.stopped}
          </p>
        ) : null}
        {state === 'failed' ? (
          <p role="alert" className={styles.error}>
            {t.downloads.torrent.startFailed}
          </p>
        ) : null}
        {on ? (
          <div className={styles.statusActions}>
            {state === 'stopped' ? (
              <Button
                onClick={() => {
                  setStatus('starting');
                  resume.current = true;
                  clearStopped();
                }}
              >
                {t.downloads.torrent.restart}
              </Button>
            ) : (
              <Button disabled={state !== 'ready'} onClick={() => setAdding(true)}>
                <Icon name="plus" size={18} />
                {t.downloads.torrent.add.button}
              </Button>
            )}
          </div>
        ) : null}
      </div>

      {on && status === 'ready' && torrents && torrents.length === 0 ? (
        <DownloadsEmpty title={t.downloads.torrent.empty.title}>
          {t.downloads.torrent.empty.body}
        </DownloadsEmpty>
      ) : null}
      {on ? (
        <ul
          className={`${tileStyles.grid} ${styles.torrentTiles}`}
          aria-label={t.downloads.torrent.title}
        >
          {list.map((x) => (
            <TorrentTile
              key={x.id}
              torrent={x}
              current={currentId === x.id}
              onOpen={() => onOpen(x.id)}
              onDeleteData={() => onDeleteData(x)}
            />
          ))}
        </ul>
      ) : null}

      {on ? (
        // Settings that are set once: folded away under the tiles (P8), opened on demand.
        <details className={styles.more}>
          <summary>
            <span>{tDownloads.torrentTile.more}</span>
            <Icon name="chevronDown" size={18} />
          </summary>
          <div className={styles.moreBody}>
            {launch.supported ? (
              <div>
                <h3>{t.downloads.torrent.launch.title}</h3>
                <p className={styles.hint}>{t.downloads.torrent.launch.help}</p>
                <Button onClick={() => void toggleAssociation()}>
                  {launchRegistered
                    ? t.downloads.torrent.launch.remove
                    : t.downloads.torrent.launch.register}
                </Button>
              </div>
            ) : null}
            <div role="group" aria-describedby={hintId}>
              <Switch
                label={t.downloads.settings.torrentDht}
                checked={dht}
                onChange={(v) => void setNetwork({ dht: v })}
              />
              <Switch
                label={t.downloads.settings.torrentUpnp}
                checked={upnp}
                onChange={(v) => void setNetwork({ upnp: v })}
              />
              <p id={hintId} className={styles.hint}>
                {t.downloads.torrent.deviceOnly}
              </p>
            </div>
            <TorrentIp />
          </div>
        </details>
      ) : null}
      <AddTorrentDialog
        open={adding}
        defaultFolder={device.folder}
        initial={initial}
        onClose={() => setAdding(false)}
      />
    </section>
  );
}

type StateWord = 'off' | 'starting' | 'ready' | 'stopped' | 'failed';

const STATE_ICON: Record<StateWord, IconName> = {
  off: 'power',
  starting: 'clock',
  ready: 'check',
  stopped: 'pause',
  failed: 'alert',
};

const TONE: Record<TorrentInfo['state'], TileTone> = {
  starting: 'wait',
  downloading: 'run',
  seeding: 'run',
  paused: 'wait',
  done: 'done',
  error: 'problem',
};

/** "220 MB von 480 MB" */
const sizesOf = (x: TorrentInfo) =>
  tDownloads.row.progress(formatBytes(x.progressBytes), formatBytes(x.totalBytes));

/** The state chip's words: the share rides along while it still loads. */
function stateOf(x: TorrentInfo): string {
  const word = t.downloads.torrent.state[x.state];
  if (x.state !== 'downloading' && x.state !== 'paused' && x.state !== 'starting') return word;
  return tDownloads.tile.share(
    word,
    t.ui.rowPieces.percent(percent(x.progressBytes, x.totalBytes)),
  );
}

function TorrentTile({
  torrent: x,
  current,
  onOpen,
  onDeleteData,
}: {
  torrent: TorrentInfo;
  current: boolean;
  onOpen: () => void;
  onDeleteData: () => void;
}) {
  const platform = getPlatform().torrent;
  const running = x.state === 'downloading' || x.state === 'seeding' || x.state === 'starting';
  const loading = x.state === 'downloading';
  const seeding = x.state === 'seeding';
  const facts: MetaChip[] = loading
    ? [
        { icon: 'download', label: sizesOf(x) },
        { icon: 'users', label: t.downloads.torrent.row.peers(x.peers) },
      ]
    : [
        { icon: 'download', label: sizesOf(x) },
        { icon: 'swap', label: t.downloads.torrent.row.ratio(x.ratio.toFixed(2)) },
      ];
  return (
    <FileTile
      name={x.name}
      kind={kindOf(x.name, 'folder')}
      pct={x.totalBytes > 0 ? percent(x.progressBytes, x.totalBytes) : null}
      tone={TONE[x.state]}
      state={stateOf(x)}
      stateIcon={seeding ? 'upload' : x.state === 'starting' ? 'clock' : undefined}
      figure={
        loading
          ? tDownloads.row.speed(formatBytes(x.downBps))
          : seeding
            ? tDownloads.row.speed(formatBytes(x.upBps))
            : undefined
      }
      figureIcon={seeding ? 'upload' : 'download'}
      figureNote={loading ? t.downloads.torrent.row.up(formatBytes(x.upBps)) : undefined}
      facts={facts}
      error={x.error}
      current={current}
      onOpen={onOpen}
      testId="torrent-tile"
      actions={
        <>
          {running ? (
            <IconButton
              label={t.downloads.torrent.actions.pause}
              onClick={() => void platform.pause(x.id)}
            >
              <Icon name="pause" />
            </IconButton>
          ) : (
            <IconButton
              label={t.downloads.torrent.actions.resume}
              onClick={() => void platform.resume(x.id)}
            >
              <Icon name="play" />
            </IconButton>
          )}
        </>
      }
      menuLabel={tDownloads.actions.more}
      menu={[
        {
          id: 'remove',
          label: t.downloads.torrent.actions.remove,
          onSelect: () => void platform.remove(x.id, false),
        },
        {
          id: 'removeData',
          label: t.downloads.torrent.actions.removeData,
          danger: true,
          onSelect: onDeleteData,
        },
      ]}
    />
  );
}

/** What the detail of a torrent shows: speeds, peers, ratio, folder and info hash (P5). */
export function torrentDetail(x: TorrentInfo, onDeleteData: () => void): FileDetailContent {
  const platform = getPlatform().torrent;
  const kind = kindOf(x.name, 'folder');
  const running = x.state === 'downloading' || x.state === 'seeding' || x.state === 'starting';
  const live = x.state === 'downloading' || x.state === 'seeding';
  return {
    eyebrow: tDownloads.torrentTile.eyebrow(tDownloads.kinds[kind]),
    title: x.name,
    figure: formatBytes(x.totalBytes),
    facts: [
      { label: tDownloads.detail.state, value: stateOf(x) },
      { label: tDownloads.detail.size, value: sizesOf(x) },
      ...(live
        ? [
            {
              label: tDownloads.torrentTile.down,
              value: tDownloads.row.speed(formatBytes(x.downBps)),
            },
            {
              label: tDownloads.torrentTile.up,
              value: tDownloads.row.speed(formatBytes(x.upBps)),
            },
            { label: tDownloads.torrentTile.peers, value: formatNumber(x.peers) },
          ]
        : []),
      { label: tDownloads.torrentTile.ratio, value: x.ratio.toFixed(2) },
      ...(x.error ? [{ label: tDownloads.detail.error, value: x.error }] : []),
    ],
    long: [
      { label: tDownloads.detail.path, value: x.dir },
      {
        label: tDownloads.torrentTile.infoHash,
        value: <span className={styles.hash}>{x.infoHash}</span>,
      },
    ],
    actions: (
      <>
        {running ? (
          <Button onClick={() => void platform.pause(x.id)}>
            <Icon name="pause" size={18} />
            {t.downloads.torrent.actions.pause}
          </Button>
        ) : (
          <Button onClick={() => void platform.resume(x.id)}>
            <Icon name="play" size={18} />
            {t.downloads.torrent.actions.resume}
          </Button>
        )}
        <Button variant="ghost" onClick={onDeleteData}>
          <Icon name="trash" size={18} />
          {t.downloads.torrent.actions.removeData}
        </Button>
      </>
    ),
  };
}
