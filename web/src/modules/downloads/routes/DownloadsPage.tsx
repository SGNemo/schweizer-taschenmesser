import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { getPlatform } from '@/core/platform';
import type { DownloadJob } from '@/core/platform/downloads';
import { useSettings } from '@/core/settings/settings';
import { StartDataMenu } from '@/core/importer/StartDataMenu';
import { t } from '@/strings';
import {
  Button,
  Dialog,
  Form,
  FormActions,
  Icon,
  IconButton,
  ItemList,
  ItemRow,
  PageAction,
  PageHeader,
  Progress,
  Segmented,
  TextField,
} from '@/ui';
import { formatNumber } from '@/core/i18n/format';
import { HeroFigure, HeroSlot } from '@/ui/identity';
import { MEANINGS } from '@/ui/semantics';
import type { IconName } from '@/ui/icons';
import { DownloadsEmpty } from '../components/DownloadsEmpty';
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
import { TorrentSection, asTorrentSource, type TorrentIncoming } from './TorrentSection';
import styles from './DownloadsPage.module.css';
import { tDownloads } from '@/strings.downloads';

const ERRORS = ['scheme', 'url', 'dir', 'hash', 'blocked'] as const;

export default function DownloadsPage() {
  const platform = getPlatform().downloads;
  const [params, setParams] = useSearchParams();
  const jobs = useJobs((s) => s.jobs);
  const [stored] = useSettings('module.downloads', settings.schema, settings.defaults);
  const prefs = (stored ?? settings.defaults) as DownloadsPrefs;

  const [filter, setFilter] = useState<JobFilter>('all');
  const [adding, setAdding] = useState<string | null>(null);
  // A magnet link / .torrent path from `?add=` (OS association, browser): the torrent dialog takes it.
  const [incoming, setIncoming] = useState<TorrentIncoming | null>(null);
  const [verifying, setVerifying] = useState<DownloadJob | null>(null);
  const [deleting, setDeleting] = useState<DownloadJob | null>(null);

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
      <p className={styles.hint}>{tDownloads.hint}</p>
      {all.length > 0 ? (
        <div className={styles.bar}>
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
        </div>
      ) : null}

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

      <ItemList label={t.downloads.meta.name}>
        {shown.map((j) => (
          <JobRow
            key={j.id}
            job={j}
            onVerify={() => setVerifying(j)}
            onDeleteData={() => setDeleting(j)}
          />
        ))}
      </ItemList>

      <TorrentSection
        prefs={prefs}
        incoming={incoming}
        onIncomingHandled={() => setIncoming(null)}
      />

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
    </>
  );
}

function JobRow({
  job,
  onVerify,
  onDeleteData,
}: {
  job: DownloadJob;
  onVerify: () => void;
  onDeleteData: () => void;
}) {
  const platform = getPlatform().downloads;
  const pct = percent(job.done, job.total);
  const sizes = job.total
    ? tDownloads.row.progress(formatBytes(job.done), formatBytes(job.total))
    : tDownloads.row.unknownTotal(formatBytes(job.done));
  const eta = etaSeconds(job);
  const speed =
    job.state === 'running' && job.speedBps > 0
      ? ` · ${tDownloads.row.speed(formatBytes(job.speedBps))}${eta !== null ? ` · ${tDownloads.row.eta(formatEta(eta))}` : ''}`
      : '';
  const failed =
    job.state === 'failed'
      ? ((tDownloads.failed as Record<string, string>)[job.error ?? ''] ?? tDownloads.errors.other)
      : null;
  const canPause = job.state === 'running' || job.state === 'queued';
  const canResume = job.state === 'paused' || job.state === 'failed';

  return (
    <ItemRow
      title={job.fileName}
      meta={
        job.state === 'done' ? (
          // Checksum and folder sit in the row's main slot, flush with the title (U29).
          <span className={styles.metaLines}>
            <span>{`${tDownloads.state[job.state]} · ${sizes}${speed}`}</span>
            {job.sha256 ? (
              <span>
                {tDownloads.checksum.label}: <span className={styles.hash}>{job.sha256}</span>
                {job.hashCheck
                  ? ` · ${job.hashCheck === 'match' ? tDownloads.checksum.match : tDownloads.checksum.mismatch}`
                  : ''}
              </span>
            ) : null}
            <span>{job.dir}</span>
          </span>
        ) : (
          `${tDownloads.state[job.state]} · ${sizes}${speed}`
        )
      }
      lead={<StateIcon state={job.state} />}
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
            <Icon name="external" />
          </IconButton>
        </>
      }
      menuLabel={tDownloads.actions.more}
      menu={[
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
        ...(job.state === 'done'
          ? [{ id: 'verify', label: tDownloads.checksum.verify, onSelect: onVerify }]
          : []),
      ]}
    >
      {job.state !== 'done' || failed ? (
        <div className={styles.detail}>
          {job.state !== 'done' ? (
            <Progress
              value={job.done}
              max={job.total ?? Math.max(job.done, 1)}
              label={`${job.fileName} ${pct} %`}
            />
          ) : null}
          {failed ? <span className={styles.error}>{failed}</span> : null}
        </div>
      ) : null}
    </ItemRow>
  );
}

const STATE_ICON: Record<DownloadJob['state'], IconName> = {
  queued: 'clock',
  running: 'download',
  paused: 'pause',
  done: 'check',
  failed: 'alert',
};

/** The state as an icon; only a failed job is coloured (red), the word is in the row's context line. */
function StateIcon({ state }: { state: DownloadJob['state'] }) {
  return (
    <span style={state === 'failed' ? { color: MEANINGS.overdue.color } : undefined}>
      <Icon name={STATE_ICON[state]} />
    </span>
  );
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
