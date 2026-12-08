import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { getPlatform } from '@/core/platform';
import type { DownloadJob } from '@/core/platform/downloads';
import { useSettings } from '@/core/settings/settings';
import { StartDataMenu } from '@/core/importer/StartDataMenu';
import { t } from '@/strings';
import type { TorrentInfo } from '@/core/platform/torrent';
import {
  Button,
  Dialog,
  Form,
  FormActions,
  Icon,
  IconButton,
  PageAction,
  PageHeader,
  Segmented,
  SplitView,
  TextField,
  useSplitView,
  type MetaChip,
} from '@/ui';
import { formatNumber } from '@/core/i18n/format';
import { HeroFigure, HeroSlot } from '@/ui/identity';
import { DownloadsEmpty } from '../components/DownloadsEmpty';
import { FileDetail, type FileDetailContent } from '../components/FileDetail';
import { FileTile, type TileTone } from '../components/FileTile';
import tileStyles from '../components/FileTile.module.css';
import { extensionOf, kindOf } from '../components/fileKind';
import {
  bandSummary,
  etaSeconds,
  formatBytes,
  formatEta,
  matchesFilter,
  percent,
  type JobFilter,
} from '../lib/format';
import { settingsRepo } from '@/core/settings/settings';
import { adoptSyncedOnce, readDevicePrefs, setDevicePrefs } from '../devicePrefs';
import { settings, type DownloadsPrefs } from '../settings';
import { ensureWatching, useJobs } from '../store';
import { useTorrents } from '../torrentStore';
import {
  TorrentSection,
  asTorrentSource,
  torrentDetail,
  type TorrentIncoming,
} from './TorrentSection';
import styles from './DownloadsPage.module.css';
import { tDownloads } from '@/strings.downloads';

const ERRORS = ['scheme', 'url', 'dir', 'hash', 'blocked'] as const;

/** The tile picked for the detail: a plain download or a torrent (their ids are separate). */
type Picked = { kind: 'job' | 'torrent'; id: number };

export default function DownloadsPage() {
  const platform = getPlatform().downloads;
  const [params, setParams] = useSearchParams();
  const jobs = useJobs((s) => s.jobs);
  const torrents = useTorrents((s) => s.torrents);
  const [stored] = useSettings('module.downloads', settings.schema, settings.defaults);
  const prefs = (stored ?? settings.defaults) as DownloadsPrefs;

  const [filter, setFilter] = useState<JobFilter>('all');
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

  // `?add=<address>` (from the browser or the widget) opens the add dialog; nothing starts by itself.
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
  const shown = all.filter((j) => matchesFilter(j.state, filter));
  // The most recently started job (highest id) opens its folder: the quick way to the target folder.
  const latest = all.reduce<DownloadJob | undefined>(
    (a, j) => (!a || j.id > a.id ? j : a),
    undefined,
  );

  const pickedJob = picked?.kind === 'job' ? all.find((j) => j.id === picked.id) : undefined;
  const pickedTorrent =
    picked?.kind === 'torrent' ? torrents?.find((x) => x.id === picked.id) : undefined;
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
      })
    : pickedTorrent
      ? torrentDetail(pickedTorrent, () => {
          if (!wide) close();
          setDeletingTorrent(pickedTorrent);
        })
      : null;
  // The picked item is gone (removed, or the torrent list went with an engine stop): the pick goes too, so a
  // torrent that comes back under the same id after a restart does not reopen its detail by itself.
  if (picked && detail === null) setPicked(null);
  const toggle = (next: Picked) =>
    setPicked((p) => (p && p.kind === next.kind && p.id === next.id ? null : next));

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
      <PageHeader title={t.downloads.meta.name}>
        {/* The page's one entry; an empty page's own button is filled instead. */}
        <PageAction
          short={tDownloads.band.short}
          variant={jobs && jobs.length === 0 ? 'secondary' : 'primary'}
          onClick={() => setAdding('')}
        >
          <Icon name="plus" size={18} />
          {tDownloads.add.button}
        </PageAction>
        {/* QA 7 (HD3): the way to the target folder is rare – in the head's ⋯ beside the gear, no second text button. */}
        <StartDataMenu
          moduleId="downloads"
          items={
            latest
              ? [
                  {
                    id: 'folder',
                    label: tDownloads.folder.show,
                    onSelect: () => void platform.reveal(latest.id),
                  },
                ]
              : []
          }
        />
      </PageHeader>
      {/* The promise stands once, as one quiet line beside the filter (P8), not as a paragraph on top. */}
      <div className={styles.bar}>
        {all.length > 0 ? (
          <Segmented
            label={tDownloads.filter.label}
            value={filter}
            options={[
              { value: 'all', label: tDownloads.filter.all },
              { value: 'active', label: tDownloads.filter.active },
              { value: 'done', label: tDownloads.filter.done },
              { value: 'problems', label: tDownloads.filter.problems },
            ]}
            onChange={(v) => setFilter(v as JobFilter)}
          />
        ) : null}
        <p className={styles.safe}>
          <Icon name="lock" size={16} />
          <span>{tDownloads.hint}</span>
        </p>
      </div>

      <SplitView
        enabled={wide && detail !== null}
        asideLabel={tDownloads.detail.label}
        aside={<FileDetail wide content={detail} label={tDownloads.detail.label} onClose={close} />}
      >
        {jobs && jobs.length === 0 ? (
          <DownloadsEmpty title={tDownloads.empty.title}>
            <p>{tDownloads.empty.body}</p>
            <Button variant="primary" onClick={() => setAdding('')}>
              {tDownloads.add.button}
            </Button>
          </DownloadsEmpty>
        ) : null}

        {jobs && jobs.length > 0 && shown.length === 0 ? (
          <p className={styles.hint}>{tDownloads.filter.none}</p>
        ) : null}

        <ul className={tileStyles.grid} aria-label={t.downloads.meta.name}>
          {shown.map((j) => (
            <JobTile
              key={j.id}
              job={j}
              current={picked?.kind === 'job' && picked.id === j.id}
              onOpen={() => toggle({ kind: 'job', id: j.id })}
              onVerify={() => setVerifying(j)}
              onDeleteData={() => setDeleting(j)}
            />
          ))}
        </ul>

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

  return (
    <FileTile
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
  on: { onVerify: () => void; onDeleteData: () => void },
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
      await platform.add(url.trim(), dir, hash.trim() || undefined);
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
      <Form onSubmit={() => void submit()}>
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
      <Form onSubmit={() => void submit()}>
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
