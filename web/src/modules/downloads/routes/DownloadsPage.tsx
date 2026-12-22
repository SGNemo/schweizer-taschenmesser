import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useArrivals, type ArrivalGroup } from '@/core/modules/arrivals';
import type { Arrival } from '@/core/modules/types';
import { sendLine, sendToDevice, useDeviceTargets } from '@/core/exchange/send';
import { useUiStore } from '@/stores/ui';
import { getPlatform } from '@/core/platform';
import type { DownloadJob } from '@/core/platform/downloads';
import { useSettings } from '@/core/settings/settings';
import { StartDataMenu } from '@/core/importer/StartDataMenu';
import { t } from '@/strings';
import type { TorrentInfo } from '@/core/platform/torrent';
import {
  Button,
  ErrorState,
  Dialog,
  Form,
  FormActions,
  Icon,
  IconButton,
  PageHeader,
  Segmented,
  SplitView,
  TextField,
  useSplitView,
  type MetaChip,
} from '@/ui';
import { formatBytes, formatNumber } from '@/core/i18n/format';
import { HeroFigure, HeroSlot } from '@/ui/identity';
import { DownloadsEmpty } from '../components/DownloadsEmpty';
import { SourcesEmpty } from '../components/SourcesEmpty';
import { FileDetail, type FileDetailContent } from '../components/FileDetail';
import { FileTile, type TileTone } from '../components/FileTile';
import tileStyles from '../components/FileTile.module.css';
import { extensionOf, kindOf } from '../components/fileKind';
import { bandSummary, etaSeconds, formatEta, percent } from '../lib/format';
import { hostOf, markNew, sendableAddress, seenAt } from '../lib/arrivals';
import { fileToVault, jobCanFile, refusalWords } from '../lib/toVault';
import { ARRIVAL_TONE, ArrivalTile, arrivalDetail } from './ArrivalTile';
import { settingsRepo } from '@/core/settings/settings';
import { adoptSyncedOnce, readDevicePrefs, setDevicePrefs } from '../devicePrefs';
import { settings, type DownloadsPrefs } from '../settings';
import { ensureWatching, useJobs } from '../store';
import { useTorrents } from '../torrentStore';
import {
  TORRENT_TILE_ID,
  TorrentSection,
  asTorrentSource,
  torrentDetail,
  type TorrentIncoming,
} from './TorrentSection';
import styles from './DownloadsPage.module.css';
import { tDownloads } from '@/strings.downloads';
import { tExchange } from '@/strings.exchange';

const ERRORS = ['scheme', 'url', 'dir', 'hash', 'blocked'] as const;

/** The tile picked for the detail: a plain download, a torrent (their ids are separate) or another module's arrival. */
type Picked =
  { kind: 'job' | 'torrent'; id: number } | { kind: 'arrival'; module: string; key: string };

/** The Eingang's source filter (L1): shown only when files came from more than one source. */
type SourceFilter = 'all' | 'web' | 'exchange';

/** One tile of the Eingang: a plain download or a file another module received. */
type Entry =
  | { type: 'job'; job: DownloadJob; at: number }
  | { type: 'arrival'; group: ArrivalGroup; item: Arrival; at: number };

export default function DownloadsPage() {
  const platform = getPlatform().downloads;
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const jobs = useJobs((s) => s.jobs);
  const watchFailed = useJobs((s) => s.failed);
  const torrents = useTorrents((s) => s.torrents);
  const arrivals = useArrivals();
  const [stored] = useSettings('module.downloads', settings.schema, settings.defaults);
  const prefs = (stored ?? settings.defaults) as DownloadsPrefs;

  const [filter, setFilter] = useState<SourceFilter>('all');
  const [adding, setAdding] = useState<string | null>(null);
  // A magnet link / .torrent path from `?add=` (OS association, browser): the torrent dialog takes it.
  const [incoming, setIncoming] = useState<TorrentIncoming | null>(null);
  const [verifying, setVerifying] = useState<DownloadJob | null>(null);
  const [deleting, setDeleting] = useState<DownloadJob | null>(null);
  const [deletingTorrent, setDeletingTorrent] = useState<TorrentInfo | null>(null);
  // Master–detail (P7): on a wide page the picked tile's detail lies beside the tiles, below that width in a sheet.
  const wide = useSplitView();
  const [picked, setPicked] = useState<Picked | null>(null);

  useEffect(() => {
    ensureWatching();
    // the old synced row, read raw (its torrent keys are no longer in the schema)
    void settingsRepo
      .get('module.downloads')
      .then(adoptSyncedOnce)
      .catch(() => undefined);
  }, []);

  // The speed limit of the setting applies to everything while the page (or the widget) is open.
  useEffect(() => {
    if (platform.supported) void platform.setLimit(Math.round(prefs.limitKb * 1024));
  }, [platform, prefs.limitKb]);

  // `?add=<address>` (the browser's „Ordner wählen …“, the widget, the OS) opens the add dialog; nothing starts by itself.
  useEffect(() => {
    if (!params.has('add')) return;
    const url = params.get('add') ?? '';
    setParams({}, { replace: true });
    const torrent = asTorrentSource(url);
    queueMicrotask(() => (torrent ? setIncoming(torrent) : setAdding(url)));
  }, [params, setParams]);

  if (!platform.supported) {
    return (
      <>
        <PageHeader title={t.downloads.meta.name} />
        <DownloadsEmpty title={tDownloads.unsupported.title}>
          {tDownloads.unsupported.body}
        </DownloadsEmpty>
      </>
    );
  }

  const all = jobs ?? [];
  const summary = bandSummary(all);
  const received = (arrivals ?? []).flatMap((group) =>
    group.items.map((item): Entry => ({ type: 'arrival', group, item, at: item.at })),
  );
  const web = all.map((job): Entry => ({ type: 'job', job, at: seenAt(job.id) }));
  const sources = (web.length > 0 ? 1 : 0) + (received.length > 0 ? 1 : 0);
  const effective: SourceFilter = sources > 1 ? filter : 'all';
  const entries = [
    ...(effective === 'exchange' ? [] : web),
    ...(effective === 'web' ? [] : received),
  ].sort(byNewest);
  const coming = entries.filter((e) => entryTone(e) === 'run' || entryTone(e) === 'wait');
  const missed = entries.filter((e) => entryTone(e) === 'problem');
  const arrived = entries.filter((e) => entryTone(e) === 'done');
  // Each source shows as soon as it is known; the empty state waits for both, so it never flashes before the exchange
  // answers (and a source that never answers does not hide the other). Torrents in the list are not „nothing“ either.
  const any = web.length + received.length > 0;
  const nothing =
    !watchFailed && !any && !torrents?.length && jobs !== undefined && arrivals !== undefined;
  // One source left: the filter goes back to „Alle“, so an old choice does not come back by itself with the second.
  if (sources <= 1 && filter !== 'all') setFilter('all');
  // The most recently started job (highest id) opens its folder: the quick way to the target folder.
  const latest = all.reduce<DownloadJob | undefined>(
    (a, j) => (!a || j.id > a.id ? j : a),
    undefined,
  );

  const pickedJob = picked?.kind === 'job' ? all.find((j) => j.id === picked.id) : undefined;
  const pickedTorrent =
    picked?.kind === 'torrent' ? torrents?.find((x) => x.id === picked.id) : undefined;
  const pickedArrival =
    picked?.kind === 'arrival'
      ? received.find(
          (e): e is Extract<Entry, { type: 'arrival' }> =>
            e.type === 'arrival' && e.group.moduleId === picked.module && e.item.key === picked.key,
        )
      : undefined;
  const close = () => setPicked(null);
  const detail: FileDetailContent | null = pickedJob
    ? jobDetail(pickedJob, {
        onVerify: () => {
          if (!wide) close();
          setVerifying(pickedJob);
        },
        onDeleteData: () => {
          if (!wide) close();
          setDeleting(pickedJob);
        },
        onToVault: () =>
          void fileToVault(
            pickedJob.fileName,
            () => platform.read(pickedJob.id),
            (to) => void navigate(to),
          ),
      })
    : pickedTorrent
      ? torrentDetail(pickedTorrent, () => {
          if (!wide) close();
          setDeletingTorrent(pickedTorrent);
        })
      : pickedArrival
        ? arrivalDetail(
            pickedArrival.group,
            pickedArrival.item,
            () => {
              close();
              void navigate(pickedArrival.group.source.page);
            },
            (to) => void navigate(to),
          )
        : null;
  // The picked item is gone (removed, or the torrent list went with an engine stop): the pick goes too, so a
  // torrent that comes back under the same id after a restart does not reopen its detail by itself.
  if (picked && detail === null) setPicked(null);
  const isPicked = (next: Picked) =>
    picked !== null &&
    picked.kind === next.kind &&
    (next.kind === 'arrival'
      ? picked.kind === 'arrival' && picked.module === next.module && picked.key === next.key
      : picked.kind !== 'arrival' && picked.id === next.id);
  const toggle = (next: Picked) => setPicked(isPicked(next) ? null : next);

  const tile = (e: Entry) =>
    e.type === 'job' ? (
      <JobTile
        key={`job-${e.job.id}`}
        job={e.job}
        current={isPicked({ kind: 'job', id: e.job.id })}
        onOpen={() => toggle({ kind: 'job', id: e.job.id })}
        onVerify={() => setVerifying(e.job)}
        onDeleteData={() => setDeleting(e.job)}
      />
    ) : (
      <ArrivalTile
        key={`${e.group.moduleId}-${e.item.key}`}
        group={e.group}
        item={e.item}
        current={isPicked({ kind: 'arrival', module: e.group.moduleId, key: e.item.key })}
        onOpen={() => toggle({ kind: 'arrival', module: e.group.moduleId, key: e.item.key })}
      />
    );

  return (
    <>
      {/* The head's one figure: what runs right now, with its progress as the context line. Nothing runs: no figure
          and no zero. */}
      {summary.running > 0 ? (
        <HeroSlot area="figure">
          <HeroFigure
            label={t.downloads.meta.name}
            value={formatNumber(summary.running)}
            unit={tDownloads.band.unit(summary.running)}
            detail={`${summary.percent} % · ${tDownloads.band.context(formatBytes(summary.speedBps))}`}
            testId="downloads-running"
          />
        </HeroSlot>
      ) : null}
      <PageHeader title={t.downloads.meta.name} besideContent={any}>
        {/* L1: the Eingang has no typing on top – a pasted address and the target folder wait in the head's ⋯. */}
        <StartDataMenu
          moduleId="downloads"
          items={[
            { id: 'paste', label: tDownloads.actions.paste, onSelect: () => setAdding('') },
            ...(latest
              ? [
                  {
                    id: 'folder',
                    label: tDownloads.folder.show,
                    onSelect: () => void platform.reveal(latest.id),
                  },
                ]
              : []),
          ]}
        />
      </PageHeader>
      {/* The promise stands once, as one quiet line beside the filter (P8), not as a paragraph on top. */}
      {!any ? null : (
        <div className={styles.bar}>
          {sources > 1 ? (
            <Segmented
              label={tDownloads.source.label}
              value={effective}
              options={[
                { value: 'all', label: tDownloads.source.all },
                { value: 'web', label: tDownloads.source.web },
                { value: 'exchange', label: tDownloads.source.exchange },
              ]}
              onChange={(v) => setFilter(v as SourceFilter)}
            />
          ) : null}
          <p className={styles.safe}>
            <Icon name="lock" size={16} />
            <span>{tDownloads.hint}</span>
          </p>
        </div>
      )}

      <SplitView
        enabled={wide && detail !== null}
        asideLabel={tDownloads.detail.label}
        aside={<FileDetail wide content={detail} label={tDownloads.detail.label} onClose={close} />}
      >
        {watchFailed ? (
          <ErrorState title={tDownloads.watchFailed} onRetry={ensureWatching} />
        ) : null}
        {nothing ? (
          <SourcesEmpty onPaste={() => setAdding('')} torrentTile={TORRENT_TILE_ID} />
        ) : null}

        {coming.length > 0 ? (
          <section className={styles.section} aria-labelledby="downloads-coming">
            <h2 id="downloads-coming" className={styles.sectionTitle}>
              {tDownloads.sections.coming}
            </h2>
            <ul className={tileStyles.grid} data-testid="downloads-coming">
              {coming.map(tile)}
            </ul>
          </section>
        ) : null}

        {missed.length > 0 ? (
          <section className={styles.section} aria-labelledby="downloads-missed">
            <h2 id="downloads-missed" className={styles.sectionTitle}>
              {tDownloads.sections.missed}
            </h2>
            <ul className={tileStyles.grid} data-testid="downloads-missed">
              {missed.map(tile)}
            </ul>
          </section>
        ) : null}

        {arrived.length > 0 ? (
          <section className={styles.section} aria-labelledby="downloads-arrived">
            <h2 id="downloads-arrived" className={styles.sectionTitle}>
              {tDownloads.sections.arrived}
            </h2>
            <ul className={tileStyles.grid} data-testid="downloads-arrived">
              {arrived.map(tile)}
            </ul>
          </section>
        ) : null}

        <TorrentSection
          prefs={prefs}
          incoming={incoming}
          onIncomingHandled={() => setIncoming(null)}
          currentId={picked?.kind === 'torrent' ? picked.id : null}
          onOpen={(id) => toggle({ kind: 'torrent', id })}
          onDeleteData={setDeletingTorrent}
        />
      </SplitView>
      {wide ? null : (
        <FileDetail wide={false} content={detail} label={tDownloads.detail.label} onClose={close} />
      )}

      <AddDialog
        open={adding !== null}
        initialUrl={adding ?? ''}
        defaultFolder={readDevicePrefs().folder}
        onClose={() => setAdding(null)}
      />
      <VerifyDialog job={verifying} onClose={() => setVerifying(null)} />
      <Dialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title={tDownloads.deleteData.title}
        footer={
          <FormActions>
            <Button onClick={() => setDeleting(null)}>{tDownloads.add.cancel}</Button>
            <Button
              variant="danger"
              onClick={() => {
                if (deleting) void platform.remove(deleting.id, true);
                setDeleting(null);
              }}
            >
              {tDownloads.deleteData.confirm}
            </Button>
          </FormActions>
        }
      >
        <p>{deleting ? tDownloads.deleteData.body(deleting.fileName) : null}</p>
      </Dialog>
      <Dialog
        open={deletingTorrent !== null}
        onClose={() => setDeletingTorrent(null)}
        title={t.downloads.torrent.deleteData.title}
        footer={
          <FormActions>
            <Button onClick={() => setDeletingTorrent(null)}>{tDownloads.add.cancel}</Button>
            <Button
              variant="danger"
              onClick={() => {
                if (deletingTorrent) void getPlatform().torrent.remove(deletingTorrent.id, true);
                setDeletingTorrent(null);
              }}
            >
              {t.downloads.torrent.deleteData.confirm}
            </Button>
          </FormActions>
        }
      >
        <p>{deletingTorrent ? t.downloads.torrent.deleteData.body(deletingTorrent.name) : null}</p>
      </Dialog>
    </>
  );
}

const TONE: Record<DownloadJob['state'], TileTone> = {
  queued: 'wait',
  running: 'run',
  paused: 'wait',
  done: 'done',
  failed: 'problem',
};

function entryTone(e: Entry): TileTone {
  return e.type === 'job' ? TONE[e.job.state] : ARRIVAL_TONE[e.item.state];
}

/** Newest first; jobs of the same moment (the first snapshot) by id, the newest job first. */
function byNewest(a: Entry, b: Entry): number {
  if (b.at !== a.at) return b.at - a.at;
  if (a.type === 'job' && b.type === 'job') return b.job.id - a.job.id;
  return a.type === 'job' ? 1 : b.type === 'job' ? -1 : 0;
}

/** The failure of a job in words, or `null`. */
function failureOf(job: DownloadJob): string | null {
  return job.state === 'failed'
    ? ((tDownloads.failed as Record<string, string>)[job.error ?? ''] ?? tDownloads.errors.other)
    : null;
}

/** "612 MB von 1,4 GB", or "612 MB geladen" while the size is unknown. */
function sizesOf(job: DownloadJob): string {
  return job.total
    ? tDownloads.row.progress(formatBytes(job.done), formatBytes(job.total))
    : tDownloads.row.unknownTotal(formatBytes(job.done));
}

/** The state chip's words: the share rides along until the file is done. */
function stateOf(job: DownloadJob): string {
  const word = tDownloads.state[job.state];
  if (job.state === 'done' || job.state === 'failed' || !job.total) return word;
  return tDownloads.tile.share(word, t.ui.rowPieces.percent(percent(job.done, job.total)));
}

/** The full path of the file: its folder and its name, with the folder's own separator. */
function pathOf(dir: string, name: string): string {
  const sep = dir.includes('\\') ? '\\' : '/';
  return dir.endsWith(sep) ? `${dir}${name}` : `${dir}${sep}${name}`;
}

function JobTile({
  job,
  current,
  onOpen,
  onVerify,
  onDeleteData,
}: {
  job: DownloadJob;
  current: boolean;
  onOpen: () => void;
  onVerify: () => void;
  onDeleteData: () => void;
}) {
  const platform = getPlatform().downloads;
  const tone = TONE[job.state];
  const moving = job.state === 'running' && job.speedBps > 0;
  const eta = etaSeconds(job);
  const facts: MetaChip[] =
    job.state === 'done'
      ? [
          { icon: 'file', label: formatBytes(job.total ?? job.done) },
          ...(job.hashCheck
            ? [
                job.hashCheck === 'match'
                  ? { icon: 'check' as const, label: tDownloads.tile.hashMatch }
                  : { icon: 'alert' as const, label: tDownloads.tile.hashMismatch },
              ]
            : []),
        ]
      : [{ icon: 'download', label: sizesOf(job) }];
  const canPause = job.state === 'running' || job.state === 'queued';
  const canResume = job.state === 'paused' || job.state === 'failed';
  // „Adresse an … senden“ (L1): the address goes as a link card through the exchange, only from „⋯“ and only whole
  // (`sendableAddress`: no signed or token address, no shortened dead link); the file itself is package L1c.
  const deviceSide = useDeviceTargets((s) => s.side);
  const devices = useDeviceTargets((s) => s.targets);
  const plainAddress = sendableAddress(job.url);
  const toPhone = (body: string, peer: string) =>
    void sendToDevice({ body, peer }).then((o) =>
      useUiStore.getState().toast(sendLine(deviceSide, o)),
    );
  const deviceName = (name: string) => name.trim() || tExchange.peer.phone;
  const host = hostOf(job.url);
  const navigate = useNavigate();

  return (
    <FileTile
      source={{ icon: 'globe', label: host ?? tDownloads.source.web }}
      name={job.fileName}
      kind={kindOf(job.fileName)}
      pct={job.total ? percent(job.done, job.total) : null}
      tone={tone}
      state={stateOf(job)}
      stateIcon={job.state === 'queued' ? 'clock' : undefined}
      figure={moving ? tDownloads.row.speed(formatBytes(job.speedBps)) : undefined}
      figureIcon="download"
      figureNote={eta !== null ? tDownloads.row.eta(formatEta(eta)) : undefined}
      facts={facts}
      error={failureOf(job)}
      current={current}
      onOpen={onOpen}
      testId="download-tile"
      actions={
        <>
          {canPause ? (
            <IconButton
              label={tDownloads.actions.pause}
              onClick={() => void platform.pause(job.id)}
            >
              <Icon name="pause" />
            </IconButton>
          ) : null}
          {canResume ? (
            <IconButton
              label={job.state === 'failed' ? tDownloads.actions.retry : tDownloads.actions.resume}
              onClick={() => void platform.resume(job.id)}
            >
              <Icon name="play" />
            </IconButton>
          ) : null}
          <IconButton
            label={tDownloads.actions.reveal}
            onClick={() => void platform.reveal(job.id)}
          >
            <Icon name="folder" />
          </IconButton>
        </>
      }
      menuLabel={tDownloads.actions.more}
      menu={[
        ...(plainAddress
          ? devices.map((d) => ({
              id: `send-${d.id}`,
              label: tDownloads.actions.linkToPhone(deviceName(d.name)),
              onSelect: () => toPhone(plainAddress, d.id),
            }))
          : []),
        // L1b: a copy into the documents, only a harmless type of at most 10 MB (the shell checks again)
        ...(jobCanFile(job)
          ? [
              {
                id: 'toVault',
                label: tDownloads.toVault.action,
                onSelect: () =>
                  void fileToVault(
                    job.fileName,
                    () => platform.read(job.id),
                    (to) => void navigate(to),
                  ),
              },
            ]
          : []),
        ...(job.state === 'done'
          ? [{ id: 'verify', label: tDownloads.checksum.verify, onSelect: onVerify }]
          : []),
        {
          id: 'remove',
          label: tDownloads.actions.remove,
          onSelect: () => void platform.remove(job.id, false),
        },
        {
          id: 'removeData',
          label: tDownloads.actions.removeData,
          danger: true,
          onSelect: onDeleteData,
        },
      ]}
    />
  );
}

/** What the detail of a plain download shows: everything the tile leaves out (P5). */
function jobDetail(
  job: DownloadJob,
  on: { onVerify: () => void; onDeleteData: () => void; onToVault: () => void },
): FileDetailContent {
  const platform = getPlatform().downloads;
  const kind = kindOf(job.fileName);
  const ext = extensionOf(job.fileName);
  const eta = etaSeconds(job);
  const failed = failureOf(job);
  const facts = [
    { label: tDownloads.detail.state, value: stateOf(job) },
    // a finished file's size is the figure already
    ...(job.state === 'done' ? [] : [{ label: tDownloads.detail.size, value: sizesOf(job) }]),
    ...(job.state === 'running' && job.speedBps > 0
      ? [
          {
            label: tDownloads.detail.speed,
            value: `${tDownloads.row.speed(formatBytes(job.speedBps))}${eta !== null ? ` · ${tDownloads.row.eta(formatEta(eta))}` : ''}`,
          },
        ]
      : []),
    ...(failed ? [{ label: tDownloads.detail.error, value: failed }] : []),
    // L1b: a finished file that may not go into the documents says why
    ...(job.state === 'done' && refusalWords(job.fileName, job.total ?? job.done)
      ? [
          {
            label: tDownloads.toVault.why,
            value: refusalWords(job.fileName, job.total ?? job.done) ?? '',
          },
        ]
      : []),
  ];
  const long = [
    { label: tDownloads.detail.path, value: pathOf(job.dir, job.fileName) },
    { label: tDownloads.detail.address, value: job.url },
    ...(job.sha256
      ? [
          {
            label: tDownloads.checksum.label,
            value: <span className={styles.hash}>{job.sha256}</span>,
          },
        ]
      : []),
    ...(job.hashCheck
      ? [
          {
            label: tDownloads.detail.check,
            value:
              job.hashCheck === 'match' ? tDownloads.checksum.match : tDownloads.checksum.mismatch,
          },
        ]
      : []),
  ];
  return {
    eyebrow: ext ? tDownloads.detail.eyebrow(tDownloads.kinds[kind], ext) : tDownloads.kinds[kind],
    title: job.fileName,
    figure: formatBytes(job.total ?? job.done),
    facts,
    long,
    actions: (
      <>
        <Button onClick={() => void platform.reveal(job.id)}>
          <Icon name="folder" size={18} />
          {tDownloads.actions.reveal}
        </Button>
        {jobCanFile(job) ? (
          <Button onClick={on.onToVault}>
            <Icon name="file" size={18} />
            {tDownloads.toVault.action}
          </Button>
        ) : null}
        {job.state === 'done' ? (
          <Button onClick={on.onVerify}>{tDownloads.checksum.verify}</Button>
        ) : null}
        <Button variant="ghost" onClick={on.onDeleteData}>
          <Icon name="trash" size={18} />
          {tDownloads.actions.removeData}
        </Button>
      </>
    ),
  };
}

function AddDialog({
  open,
  initialUrl,
  defaultFolder,
  onClose,
}: {
  open: boolean;
  initialUrl: string;
  defaultFolder: string;
  onClose: () => void;
}) {
  const platform = getPlatform().downloads;
  const [url, setUrl] = useState('');
  const [dir, setDir] = useState('');
  const [hash, setHash] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [wasOpen, setWasOpen] = useState(false);

  // Each opening starts from the given address and the chosen (or system) folder.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setUrl(initialUrl);
      setHash('');
      setError(null);
      setDir(defaultFolder);
    }
  }
  useEffect(() => {
    if (open && !dir)
      void platform
        .defaultDir()
        .then(setDir)
        .catch(() => undefined);
  }, [open, dir, platform]);

  async function submit() {
    try {
      markNew((await platform.add(url.trim(), dir, hash.trim() || undefined)).id);
      onClose();
    } catch (e) {
      const code = e instanceof Error ? e.message : String(e);
      setError(
        (ERRORS as readonly string[]).includes(code)
          ? (tDownloads.errors as Record<string, string>)[code]!
          : tDownloads.errors.other,
      );
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={tDownloads.add.title}>
      <Form onSubmit={submit}>
        <TextField
          label={tDownloads.add.url}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          data-autofocus
        />
        {url.trim().toLowerCase().startsWith('http://') ? (
          <p className={styles.sub}>{tDownloads.add.http}</p>
        ) : null}
        {/* shown only: a folder is chosen in the system dialog, which Nemo remembers (DL6) */}
        <TextField
          label={tDownloads.add.folder}
          hint={tDownloads.add.folderHelp}
          value={dir}
          readOnly
        />
        <div>
          <Button
            onClick={() =>
              void platform.pickDir().then((picked) => {
                if (!picked) return;
                setDir(picked);
                setDevicePrefs({ folder: picked });
              })
            }
          >
            {tDownloads.add.pick}
          </Button>
        </div>
        <TextField
          label={tDownloads.add.hash}
          hint={tDownloads.add.hashHelp}
          value={hash}
          onChange={(e) => setHash(e.target.value)}
        />
        {error ? (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        ) : null}
        <FormActions>
          <Button onClick={onClose}>{tDownloads.add.cancel}</Button>
          <Button type="submit" variant="primary" disabled={!url.trim() || !dir}>
            {tDownloads.add.submit}
          </Button>
        </FormActions>
      </Form>
    </Dialog>
  );
}

function VerifyDialog({ job, onClose }: { job: DownloadJob | null; onClose: () => void }) {
  const platform = getPlatform().downloads;
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [wasOpen, setWasOpen] = useState(false);
  if ((job !== null) !== wasOpen) {
    setWasOpen(job !== null);
    if (job) {
      setValue('');
      setError(null);
    }
  }
  async function submit() {
    if (!job) return;
    try {
      await platform.verify(job.id, value.trim());
      onClose();
    } catch {
      setError(tDownloads.errors.hash);
    }
  }
  return (
    <Dialog open={job !== null} onClose={onClose} title={tDownloads.checksum.verifyTitle}>
      <Form onSubmit={submit}>
        <TextField
          label={tDownloads.checksum.field}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          data-autofocus
        />
        {error ? (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        ) : null}
        <FormActions>
          <Button onClick={onClose}>{tDownloads.add.cancel}</Button>
          <Button type="submit" variant="primary" disabled={!value.trim()}>
            {tDownloads.checksum.submit}
          </Button>
        </FormActions>
      </Form>
    </Dialog>
  );
}
