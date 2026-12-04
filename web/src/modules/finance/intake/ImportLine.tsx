/**
 * The import lines on top of the Buchungen tab (CONCEPT-INTAKE §1, COPY §7, A11Y §7): one per held file, oldest
 * first. "Übernehmen" is the line's one primary; "Ansehen" opens the shared preview. A status region exists before
 * any message (never `role="status"` on an inserted row); after the user's own pick or drop the line's title takes the
 * focus, after "Übernehmen" its "Rückgängig".
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ImportPreview } from '@/core/importer/ImportPreview';
import { getPlatform } from '@/core/platform';
import { Button, Dialog, Icon, ListSurface } from '@/ui';
import { BANK_ACCEPT } from './checkFile';
import {
  addBankFile,
  advance,
  dismissLine,
  setRows,
  submitMapping,
  takeLine,
  undoLine,
} from './line';
import { useImportLines, type HeldFile } from './lineStore';
import { countParts, refusalText, selectedCounts, splitSentence, titleOf } from './lineText';
import styles from './ImportLine.module.css';
import { tFinance } from '@/strings.finance';

/**
 * Package 4b: the other ways in, named once under "Datei einlesen" (COPY §7): "Teilen → Nemo" in the Android app, and
 * in the installed PWA where its share target exists (Chromium, `display-mode: standalone`); elsewhere nothing.
 */
export function shareHint(): string {
  const i = tFinance.import;
  if (getPlatform().share.takePendingFile) return i.shareAndroid;
  if (getPlatform().kind !== 'web' || typeof window === 'undefined') return '';
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches === true;
  const chromium = 'userAgentData' in navigator;
  return standalone && chromium ? i.sharePwa : '';
}

/**
 * "Datei einlesen" beside the search: a quiet button that opens the file picker. A refused pick says why right there
 * (bound to the button, polite) and the focus stays on the button (A11Y §7).
 */
export function PickBankFile() {
  const i = tFinance.import;
  const input = useRef<HTMLInputElement>(null);
  const [refused, setRefused] = useState('');
  const [hint] = useState(shareHint);
  const id = useId();
  return (
    <span className={styles.pick} data-import-pick="">
      <Button
        variant="ghost"
        aria-describedby={refused ? `${id}-why` : undefined}
        onClick={() => input.current?.click()}
      >
        <Icon name="upload" size={20} />
        {i.button}
      </Button>
      <input
        ref={input}
        type="file"
        accept={BANK_ACCEPT}
        hidden
        tabIndex={-1}
        data-testid="import-file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          void addBankFile(file).then((r) => setRefused(r.refused ? refusalText(r.refused) : ''));
        }}
      />
      <span id={`${id}-why`} className={styles.why} aria-live="polite">
        {refused}
      </span>
      {refused ? null : hint ? <span className={styles.why}>{hint}</span> : null}
    </span>
  );
}

/** "·" between parts is hidden from screen readers; the parts read as a list of phrases. */
function Parts({ parts }: { parts: string[] }) {
  return (
    <>
      {parts.map((p, n) => (
        <span key={p}>
          {n > 0 ? <span aria-hidden="true"> · </span> : null}
          {n > 0 ? <span className="sr-only">, </span> : null}
          {p}
        </span>
      ))}
    </>
  );
}

export function ImportLines() {
  const files = useImportLines((s) => s.files);
  const announceFor = useImportLines((s) => s.focus);
  // One message per step of a line the user started here (line.ts sets it); the region is in the DOM before it.
  const message = useImportLines((s) => s.say);
  return (
    <>
      <p className="sr-only" aria-live="polite" data-testid="import-live">
        {message}
      </p>
      {files.length > 0 ? (
        <div className={styles.stack} data-testid="import-lines">
          {files.map((f) => (
            <ImportLine
              key={f.id}
              file={f}
              focusTitle={f.id === announceFor}
              several={files.length > 1}
            />
          ))}
        </div>
      ) : null}
    </>
  );
}

function ImportLine({
  file,
  focusTitle,
  several,
}: {
  file: HeldFile;
  focusTitle: boolean;
  /** More than one line: each names its file (A11Y §7). */
  several: boolean;
}) {
  const i = tFinance.import;
  const s = file.state;
  const titleRef = useRef<HTMLSpanElement>(null);
  const undoRef = useRef<HTMLSpanElement>(null);
  const closeRef = useRef<HTMLSpanElement>(null);
  const [viewing, setViewing] = useState(false);
  const [running, setRunning] = useState(false);
  // In flight also when this component was remounted meanwhile (the guard lives in line.ts).
  const busy = running || Boolean(file.working);
  // Three or more accounts: the first is chosen, as in the mockup ("Weiter" is never a dead button).
  const [pick, setPick] = useState('');
  const chosen = pick || (s.kind === 'account' ? (s.choices[0]?.id ?? '') : '');
  const [failed, setFailed] = useState(false);
  // The focus moves only on a step the user just took here (a change of state while mounted) – never when the
  // tab is shown again.
  // A line the user just started takes the focus on its first state, even one reached at once (a refused drop).
  const shown = useRef<string | null>(focusTitle ? null : s.kind);
  useEffect(() => {
    const before = shown.current;
    shown.current = s.kind;
    if (before === s.kind) return;
    if (focusTitle && s.kind !== 'busy' && s.kind !== 'done' && s.kind !== 'undone')
      titleRef.current?.focus();
    // After "Übernehmen" the focus goes to "Rückgängig", after "Rückgängig" to "Schließen" – never to <body>.
    if (s.kind === 'done') undoRef.current?.querySelector('button')?.focus();
    if (s.kind === 'undone') closeRef.current?.querySelector('button')?.focus();
  }, [focusTitle, s.kind]);
  /** The line goes: the focus moves to "Datei einlesen" (never to <body>). */
  const dismiss = () => {
    dismissLine(file.id);
    // After a dialog has closed (its focus return runs first), so the button is no longer inert.
    setTimeout(
      () => document.querySelector<HTMLButtonElement>('[data-import-pick] button')?.focus(),
      0,
    );
  };

  const run = async (job: () => Promise<void>) => {
    setRunning(true);
    setFailed(false);
    try {
      await job();
    } catch (e) {
      // Nothing half written stays (line.ts); the line says so calmly and its buttons stay.
      console.error('[finance] import step failed', e instanceof Error ? e.name : 'error');
      setFailed(true);
      // Said again on a second failure in a row (a region speaks only when its text changes).
      useImportLines.setState({ say: '' });
      setTimeout(() => useImportLines.setState({ say: tFinance.import.failed }), 50);
      // The pressed button was disabled while it ran: the focus goes to the line's title, never to <body>.
      titleRef.current?.focus();
    } finally {
      setRunning(false);
    }
  };

  if (s.kind === 'busy') return null;

  if (s.kind === 'done' || s.kind === 'undone')
    return (
      <ListSurface as="div" className={styles.line} data-testid="import-line" data-state={s.kind}>
        <div className={styles.row}>
          <span className={styles.ok}>
            <Icon name="check" size={20} />
          </span>
          <p className={styles.doneText}>
            <span>{s.kind === 'done' ? i.done(s.written) : i.undone}</span>
            {failed ? <span>{i.failed}</span> : null}
            {s.kind === 'done' ? (
              <>
                <span aria-hidden="true" className={styles.muted}>
                  ·
                </span>
                <span ref={undoRef}>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => void run(() => undoLine(file.id))}
                  >
                    {i.undo}
                  </Button>
                </span>
              </>
            ) : (
              <span ref={closeRef}>
                <Button variant="ghost" size="sm" onClick={dismiss}>
                  {i.close}
                </Button>
              </span>
            )}
          </p>
        </div>
      </ListSurface>
    );

  const ticked = selectedCounts(file);
  const nothingTicked = ticked.fresh + ticked.joined + ticked.restored === 0;
  let title = titleOf(file);
  let meta: ReactNode;
  let acts: ReactNode;
  let below: ReactNode = null;
  const away = file.away ? <span className={styles.away}>{i.dropped} </span> : null;

  if (s.kind === 'refused') {
    const [first, rest] = splitSentence(refusalText(s.reason));
    title = first;
    meta = rest || null;
    acts = (
      <Button variant="ghost" size="sm" onClick={dismiss}>
        {i.close}
      </Button>
    );
  } else if (s.kind === 'mapping') {
    title = i.generic;
    meta = (
      <>
        {away}
        {i.columns}
      </>
    );
    acts = (
      <>
        <Button variant="ghost" size="sm" onClick={() => setViewing(true)}>
          {i.view}
        </Button>
        <Button variant="ghost" size="sm" onClick={dismiss}>
          {i.dismiss}
        </Button>
      </>
    );
  } else if (s.kind === 'account') {
    const qId = `acc-q-${file.id}`;
    meta = (
      <span id={qId}>
        {away}
        {i.whichAccount}
      </span>
    );
    const dismissButton = (
      <Button variant="ghost" size="sm" onClick={dismiss}>
        {i.dismiss}
      </Button>
    );
    if (s.choices.length <= 2)
      acts = (
        <>
          <span role="group" aria-labelledby={qId} className={styles.acts}>
            {s.choices.map((a) => (
              <Button
                key={a.id}
                size="sm"
                disabled={busy}
                onClick={() => void run(() => advance(file.id, a.id))}
              >
                {a.name}
              </Button>
            ))}
          </span>
          {dismissButton}
        </>
      );
    else {
      acts = dismissButton;
      below = (
        <div className={styles.radios}>
          <div role="radiogroup" aria-labelledby={qId}>
            {s.choices.map((a) => (
              <label key={a.id} className={styles.radio}>
                <input
                  type="radio"
                  name={qId}
                  checked={chosen === a.id}
                  onChange={() => setPick(a.id)}
                />
                {a.name}
              </label>
            ))}
          </div>
          <div>
            <Button
              size="sm"
              disabled={!chosen || busy}
              onClick={() => void run(() => advance(file.id, chosen))}
            >
              {i.next}
            </Button>
          </div>
        </div>
      );
    }
  } else {
    const sel = selectedCounts(file);
    const parts = countParts(s.counts, sel);
    // "Nichts Neues darin." only when the file itself holds nothing to take; unticking in "Ansehen" keeps the line.
    const nothing = s.counts.fresh + s.counts.joined + s.counts.deleted === 0;
    meta = (
      <>
        {away}
        {nothing ? i.nothingNew : <Parts parts={parts} />}
        {nothing && parts.length > 0 ? (
          <>
            {' '}
            <Parts parts={parts} />
          </>
        ) : null}
      </>
    );
    acts = nothing ? (
      <Button variant="ghost" size="sm" onClick={dismiss}>
        {i.close}
      </Button>
    ) : (
      <>
        <Button
          variant="primary"
          size="sm"
          disabled={busy || nothingTicked}
          data-testid="import-take"
          onClick={() => void run(() => takeLine(file.id))}
        >
          {i.take}
        </Button>
        <Button variant="ghost" size="sm" disabled={busy} onClick={() => setViewing(true)}>
          {i.view}
        </Button>
      </>
    );
  }

  return (
    <ListSurface
      as="div"
      className={styles.line}
      role="group"
      label={i.lineLabel(file.name || title)}
      data-testid="import-line"
      data-state={s.kind}
    >
      <div className={styles.row} data-top={below ? 'true' : undefined}>
        <span className={styles.icon}>
          <Icon name="file" size={20} />
        </span>
        <div className={styles.main}>
          <span ref={titleRef} tabIndex={-1} className={styles.title}>
            {title}
            {several && file.name ? <span className={styles.meta}> · {file.name}</span> : null}
            {file.source === 'share' || file.source === 'pwa' ? (
              <span className={styles.meta} data-testid="import-line-shared">
                {' '}
                · {i.shared}
              </span>
            ) : null}
          </span>
          {meta ? <span className={styles.meta}>{meta}</span> : null}
          {failed ? <span className={styles.meta}>{i.failed}</span> : null}
          {below}
        </div>
        {acts ? <span className={styles.acts}>{acts}</span> : null}
      </div>
      {s.kind === 'ready' ? (
        <Dialog
          open={viewing}
          onClose={() => setViewing(false)}
          title={title}
          size="wide"
          footer={
            <>
              <Button
                variant="primary"
                disabled={busy || nothingTicked}
                onClick={() =>
                  void run(async () => {
                    setViewing(false);
                    await takeLine(file.id);
                  })
                }
              >
                {i.take}
              </Button>
              <Button variant="ghost" onClick={() => setViewing(false)}>
                {i.close}
              </Button>
              {/* Writes nothing; the line goes (the file was only held in memory). */}
              <Button
                variant="ghost"
                onClick={() => {
                  setViewing(false);
                  dismiss();
                }}
              >
                {i.dismiss}
              </Button>
            </>
          }
        >
          <p className={styles.meta}>
            <Parts parts={countParts(s.counts, selectedCounts(file))} />
          </p>
          {/* The first note names the bank – the title says it already. */}
          {s.notes.length > 1 ? <p className={styles.meta}>{s.notes.slice(1).join(' ')}</p> : null}
          <ImportPreview rows={s.rows} onChange={(rows) => setRows(file.id, rows)} />
          {s.slot?.placement === 'preview' ? (
            <s.slot.Panel
              busy={busy}
              rows={s.rows}
              submit={() => {}}
              onChange={(rows) => setRows(file.id, rows)}
            />
          ) : null}
        </Dialog>
      ) : null}
      {s.kind === 'mapping' ? (
        <Dialog open={viewing} onClose={() => setViewing(false)} title={i.columns} size="wide">
          <s.slot.Panel
            busy={busy}
            rows={[]}
            onChange={() => {}}
            submit={(extras) =>
              void run(async () => {
                setViewing(false);
                await submitMapping(file.id, extras);
              })
            }
          />
        </Dialog>
      ) : null}
    </ListSurface>
  );
}
