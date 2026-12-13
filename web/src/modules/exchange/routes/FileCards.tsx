import { useEffect, useMemo, useState } from 'react';
import { dateTimeFormat, formatBytes } from '@/core/i18n/format';
import type { ExchangeFile, ExchangeFolder, ExchangeService } from '@/core/platform/types';
import { now } from '@/core/time/now';
import { queuedLines } from '@/core/exchange/lines';
import { Button, Icon, IconButton, LeadPlate, type IconName } from '@/ui';
import {
  fileLine,
  finished,
  hasGuard,
  isImage,
  percentOf,
  answered,
  answerProblem,
  folderProblem,
  pickProblem,
  splitName,
  type Side,
} from '../files';
import { refreshFiles } from '../services';
import styles from '../exchange.module.css';
import { tExchange } from '@/strings.exchange';

/** Incoming files that still wait for an answer of this page. */
export function askingOf(files: ExchangeFile[]): ExchangeFile[] {
  return files.filter(
    (f) => f.direction === 'in' && f.state === 'asking' && !answered.has(f.token),
  );
}

/**
 * Opens the file dialog (PC: Rust's own; phone: the system picker) and reports what did not go,
 * calmly. Resolves to the lines to show (empty when everything went or nothing was chosen).
 */
export async function pickAndSend(ex: ExchangeService, peer: string): Promise<string[]> {
  try {
    const q = await ex.pickFiles(peer);
    await refreshFiles(ex);
    // several files: one group line („3 Dateien gehen an deinen PC.“), the cards show the rest
    return queuedLines(q, { to: ex.side === 'pc' ? 'phone' : 'pc' });
  } catch (e) {
    const line = pickProblem(e instanceof Error ? e.message : 'failed');
    return line ? [line] : [];
  }
}

function useThumb(ex: ExchangeService, f: ExchangeFile): string | null {
  const [url, setUrl] = useState<string | null>(null);
  const ready = f.direction === 'in' && f.state === 'done' && isImage(f);
  useEffect(() => {
    if (!ready) return;
    let gone = false;
    let made: string | null = null;
    void ex
      .thumbnail(f.token)
      .then((blob) => {
        if (gone || !blob) return;
        made = URL.createObjectURL(blob);
        setUrl(made);
      })
      .catch(() => undefined);
    return () => {
      gone = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [ex, f.token, ready]);
  return ready ? url : null;
}

/** „Alle n annehmen“ – only when more than one file asks. */
export function AskingBar({
  ex,
  files,
  onProblem,
}: {
  ex: ExchangeService;
  files: ExchangeFile[];
  onProblem: (line: string | null) => void;
}) {
  const asking = askingOf(files);
  if (asking.length < 2) return null;
  return (
    <div className={styles.askingBar}>
      <span>{tExchange.files.asking(asking.length)}</span>
      <Button
        variant="primary"
        onClick={() => {
          onProblem(null);
          const tokens = asking.map((f) => f.token);
          tokens.forEach((tk) => answered.add(tk));
          void ex
            .answerFiles(tokens, true)
            .catch((e: unknown) => {
              tokens.forEach((tk) => answered.delete(tk));
              onProblem(answerProblem(e));
            })
            .then(() => refreshFiles(ex));
        }}
      >
        {tExchange.files.actions.acceptAll(asking.length)}
      </Button>
    </div>
  );
}

/** One file card: name (cut in the middle, extension always visible), size, preview, state, the next step. */
export function FileCard({
  ex,
  file,
  side,
  onProblem,
  onPick,
  streaming,
  grouped,
}: {
  ex: ExchangeService;
  file: ExchangeFile;
  side: Side;
  /** Another incoming file streams right now. */
  streaming: boolean;
  /** Several files ask: the group line holds the filled button. */
  grouped: boolean;
  onProblem: (line: string | null) => void;
  /** Opens the dialog again (an outgoing file that is gone); `lead` stays above what it says. */
  onPick: (lead?: string) => void;
}) {
  const s = tExchange.files;
  const thumb = useThumb(ex, file);
  const incoming = file.direction === 'in';
  const image = isImage(file);
  const { start, end } = splitName(file.name);
  const time = useMemo(() => {
    const at = new Date(file.at);
    const sameDay = at.toDateString() === new Date(now()).toDateString();
    return dateTimeFormat(
      sameDay
        ? { hour: '2-digit', minute: '2-digit' }
        : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' },
    ).format(at);
  }, [file.at]);
  const from = !incoming
    ? tExchange.from.you
    : side === 'pc'
      ? tExchange.from.phone
      : tExchange.from.pc;
  const line = fileLine(file, side, answered.has(file.token) && file.state === 'asking', streaming);
  const named = (label: string) => `${label}: ${file.name}`;
  const running = file.state === 'receiving' || file.state === 'sending';
  const done = incoming && file.state === 'done';
  const other = done && file.risk === 'other';
  const act = (work: () => Promise<unknown>, fail: string = tExchange.files.failed) => {
    onProblem(null);
    void work()
      .then(() => refreshFiles(ex))
      .catch(() => onProblem(fail));
  };

  // the one next step as words, the rest as icons (P4)
  const asking = incoming && file.state === 'asking' && !answered.has(file.token);
  const main =
    done && side === 'pc' ? (
      file.risk === 'plain' ? (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => act(() => ex.openFile(file.token), s.openFailed)}
          aria-label={named(s.actions.open)}
        >
          <Icon name="external" size={16} />
          {s.actions.open}
        </Button>
      ) : (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => act(() => ex.revealFile(file.token))}
          aria-label={named(s.actions.reveal)}
        >
          <Icon name="folder" size={16} />
          {s.actions.reveal}
        </Button>
      )
    ) : done && side === 'phone' ? (
      <Button
        variant="secondary"
        size="sm"
        aria-label={named(s.actions.share)}
        onClick={() => act(() => ex.shareFile(file.token))}
      >
        {s.actions.share}
      </Button>
    ) : !incoming && finished(file) && file.state !== 'done' ? (
      <Button
        variant="secondary"
        size="sm"
        aria-label={named(s.actions.resend)}
        onClick={() => {
          onProblem(null);
          void ex
            .resendFile(file.token)
            .then(() => refreshFiles(ex))
            .catch((e: unknown) => {
              if (e instanceof Error && e.message === 'gone') onPick(s.gone);
              else {
                onProblem(pickProblem(e instanceof Error ? e.message : 'failed'));
              }
            });
        }}
      >
        <Icon name="reset" size={16} />
        {s.actions.resend}
      </Button>
    ) : null;

  return (
    <li
      className={`${styles.card} ${incoming ? styles.in : styles.out}`}
      data-testid="exchange-file"
      data-state={file.state}
      data-kind="file"
    >
      <div className={styles.cardMain}>
        <LeadPlate
          icon={iconOf(file)}
          ring={running ? percentOf(file) : undefined}
          label={running ? s.progress(file.name) : undefined}
        />
        <div className={styles.cardBody}>
          <span className={styles.meta}>
            {from} · {image ? s.kind.image : s.kind.file} · {time}
          </span>
          <span className={styles.fileName} title={file.name}>
            <span className={styles.srOnly}>{file.name}</span>
            {start ? (
              <span className={styles.nameStart} aria-hidden="true">
                {start}
              </span>
            ) : null}
            <span className={styles.nameEnd} aria-hidden="true">
              {end}
            </span>
          </span>
          <span className={styles.meta}>{formatBytes(file.size)}</span>
          {line ? (
            <span
              className={styles.stateLine}
              data-state={file.state}
              role={running || finished(file) ? undefined : 'status'}
            >
              {file.state === 'done' ? <Icon name="check" size={14} /> : null}
              {line}
            </span>
          ) : null}
        </div>
      </div>
      {thumb ? (
        <img className={styles.preview} src={thumb} alt={s.preview(file.name)} decoding="async" />
      ) : null}
      {done && hasGuard(file.name) ? <span className={styles.meta}>{s.underscore}</span> : null}
      {other ? (
        <span className={styles.warning}>
          <Icon name="alert" size={16} />
          {s.other}
        </span>
      ) : null}
      <div className={styles.actions}>
        {asking ? (
          <>
            <Button
              variant={grouped ? 'secondary' : 'primary'}
              size="sm"
              aria-label={named(s.actions.accept)}
              onClick={() => {
                answered.add(file.token);
                onProblem(null);
                void ex
                  .answerFiles([file.token], true)
                  .catch((e: unknown) => {
                    answered.delete(file.token);
                    onProblem(answerProblem(e));
                  })
                  .then(() => refreshFiles(ex));
              }}
            >
              {s.actions.accept}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              aria-label={named(s.actions.decline)}
              onClick={() => act(() => ex.answerFiles([file.token], false))}
            >
              {s.actions.decline}
            </Button>
          </>
        ) : null}
        {main}
        {done && side === 'pc' && file.risk === 'plain' ? (
          <IconButton
            label={named(s.actions.reveal)}
            onClick={() => act(() => ex.revealFile(file.token))}
          >
            <Icon name="folder" />
          </IconButton>
        ) : null}
        {done && side === 'phone' ? (
          <IconButton
            label={named(s.actions.save)}
            onClick={() => {
              onProblem(null);
              void ex
                .saveFileAs(file.token)
                .then((saved) => onProblem(saved ? s.saveDone : null))
                .catch(() => onProblem(tExchange.files.failed));
            }}
          >
            <Icon name="download" />
          </IconButton>
        ) : null}
        {!incoming && !finished(file) ? (
          <IconButton
            label={named(s.actions.withdraw)}
            onClick={() =>
              // a withdrawn file disappears quietly: it leaves the queue and the list
              act(async () => {
                await ex.withdrawFile(file.token);
                await ex.forgetFiles([file.token]);
              })
            }
          >
            <Icon name="close" />
          </IconButton>
        ) : null}
        {finished(file) ? (
          <IconButton
            // on the phone a received file lies in Nemo's own storage: its card takes it along (package 4)
            label={named(
              incoming && side === 'phone' ? s.actions.removeWithFile : s.actions.remove,
            )}
            onClick={() => act(() => ex.forgetFiles([file.token]))}
          >
            <Icon name="trash" />
          </IconButton>
        ) : null}
      </div>
    </li>
  );
}

const PACKED = /\.(zip|7z|rar|tar|gz|tgz|bz2|xz)$/i;
const SOUND = /\.(mp3|m4a|aac|ogg|opus|flac|wav)$/i;
const FILM = /\.(mp4|m4v|mov|mkv|webm|avi)$/i;

/** The plate's icon by kind (P4): picture, archive, sound, film, else a document. */
function iconOf(f: ExchangeFile): IconName {
  if (isImage(f)) return 'image';
  if (PACKED.test(f.name)) return 'package';
  if (SOUND.test(f.name)) return 'music';
  if (FILM.test(f.name)) return 'play';
  return 'file';
}

/** PC: where received files land, and the way to another folder. */
export function FolderLine({ ex }: { ex: ExchangeService }) {
  const s = tExchange.files.folder;
  const [folder, setFolder] = useState<ExchangeFolder | null>(null);
  const [note, setNote] = useState<string | null>(null);
  // choosing another folder is rare: behind one quiet button
  const [open, setOpen] = useState(false);
  const read = () =>
    void ex
      .folder()
      .then(setFolder)
      .catch(() => setFolder(null));
  useEffect(read, [ex]);
  if (!folder) return null;
  return (
    <div className={styles.folder}>
      <span className={styles.folderLine}>
        <Icon name="folder" size={16} />
        {folder.name ? s.lead(folder.name) : s.none}
      </span>
      <div className={styles.actions}>
        {folder.name ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void ex.revealFolder().catch(() => undefined)}
          >
            {s.show}
          </Button>
        ) : null}
        {folder.name ? (
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={open}
            aria-controls="exchange-folder-change"
            onClick={() => setOpen((o) => !o)}
          >
            {s.change}
          </Button>
        ) : null}
      </div>
      {open || !folder.name ? (
        <div className={styles.actions} id="exchange-folder-change">
          <Button
            variant="secondary"
            onClick={() => {
              setNote(null);
              void ex
                .chooseFolder()
                .then((r) => {
                  setNote(r === 'refused' ? s.refused : r === 'set' ? s.set : null);
                  if (r === 'set') setOpen(false);
                  read();
                })
                .catch((e: unknown) => setNote(folderProblem(e)));
            }}
          >
            {s.choose}
          </Button>
          {folder.chosen ? (
            <Button
              variant="secondary"
              onClick={() => {
                setNote(null);
                void ex
                  .resetFolder()
                  .then(() => {
                    setOpen(false);
                    read();
                  })
                  .catch((e: unknown) =>
                    setNote(
                      e instanceof Error && e.message === 'no-folder'
                        ? s.resetNone
                        : folderProblem(e),
                    ),
                  );
              }}
            >
              {s.reset}
            </Button>
          ) : null}
        </div>
      ) : null}
      {note ? (
        <p role="status" className={styles.note}>
          {note}
        </p>
      ) : null}
    </div>
  );
}
