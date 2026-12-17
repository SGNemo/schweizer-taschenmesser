import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentType,
} from 'react';
import { useBackClose, useSetupState } from '@/core/setup/hooks';
import { applicableSteps, buildSetupCtx, detectDone, allSetupSteps } from '@/core/setup/registry';
import {
  completeSetup,
  continueOutcome,
  countedSteps,
  dismissSetup,
  initialState,
  markStepDone,
  markStepSkipped,
  newSteps,
  pauseSetup,
  resumeTarget,
  stepProgress,
} from '@/core/setup/state';
import type { SetupCtx, SetupStepDef, SetupStepProps } from '@/core/setup/types';
import { t } from '@/strings';
import { tSettingsV31 } from '@/strings.settingsV31';
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  HeadEyebrow,
  HeadSurface,
  PHONE_QUERY,
  ReadableText,
  useMediaQuery,
} from '@/ui';
import { Ring } from '@/ui/identity';
import { PageContainer, PageFallback } from '../PageContainer';
import { recordError } from '@/core/diagnostics/errorLog';
import { openLine } from './openLine';
import { StepPrimaryContext } from './stepPrimary';
import styles from './SetupWizard.module.css';

type View = 'start' | 'step' | 'summary' | 'confirm' | 'quick';

/**
 * The first-run questions, in order; a step the app does not offer right now is left out. "Aussehen" (living scenes,
 * package 0) is one of them so a fresh installation sees the "Bilder" choice; it is preselected, so one tap.
 */
const QUICK_IDS = ['core.basics', 'core.look', 'core.profiles', 'core.focus', 'core.ai'] as const;

/** The short question title of a first-run step, else its normal title. */
function quickTitle(step: SetupStepDef): string {
  const q = t.setup.quick[step.id.replace('core.', '') as keyof typeof t.setup.quick];
  return q ? q.title : step.title;
}

/** The short description of a first-run question; the phone names its own way to the library (QA round 8, E5). */
function quickDescription(
  quick: { description: string; descriptionPhone?: string },
  phone: boolean,
) {
  return phone && quick.descriptionPhone ? quick.descriptionPhone : quick.description;
}

/**
 * The whole way at a glance (A02, round 5): every question or step with its state, the current one
 * marked, and in the questions also what comes afterwards. Only the questions carry a number
 * ("Frage 3 von 5"); the steps after them are listed by name (QA round 8, E2).
 */
function StepOverview({
  items,
  current,
  after,
  open,
  onToggle,
  progressOf,
}: {
  items: readonly SetupStepDef[];
  current: string;
  after: readonly SetupStepDef[];
  open: boolean;
  onToggle: (open: boolean) => void;
  progressOf: (s: SetupStepDef) => 'done' | 'skipped' | 'open';
}) {
  const quick = after.length > 0;
  const label = (s: SetupStepDef) => {
    if (s.id === current) return t.setup.overviewNow;
    const p = progressOf(s);
    return p === 'done'
      ? t.setup.statusDone
      : p === 'skipped'
        ? t.setup.statusSkipped
        : t.setup.statusOpen;
  };
  return (
    <details
      className={styles.overview}
      open={open}
      // The browser also fires "toggle" for the initial open state: only a real change is a choice.
      onToggle={(e) => {
        const now = (e.currentTarget as HTMLDetailsElement).open;
        if (now !== open) onToggle(now);
      }}
      data-testid="setup-overview"
    >
      <summary>{quick ? t.setup.overviewQuestions(items.length) : t.setup.overviewSteps}</summary>
      <ol className={styles.overviewList}>
        {items.map((s) => (
          <li key={s.id} aria-current={s.id === current ? 'step' : undefined}>
            {quick ? quickTitle(s) : s.title}{' '}
            <span className={styles.overviewState}>· {label(s)}</span>
          </li>
        ))}
      </ol>
      {quick ? <p className={styles.hint}>{t.setup.overviewAfter}</p> : null}
    </details>
  );
}

const lazyCache = new WeakMap<object, ComponentType<SetupStepProps>>();
function stepComponent(step: SetupStepDef): ComponentType<SetupStepProps> {
  let cmp = lazyCache.get(step.component);
  if (!cmp) {
    cmp = lazy(step.component);
    lazyCache.set(step.component, cmp);
  }
  return cmp;
}

function StepView({ step, ...props }: SetupStepProps & { step: SetupStepDef }) {
  const [Step] = useState(() => stepComponent(step));
  return <Step {...props} />;
}

/** Hue of the setup assistant: the same as its settings tab (`pages/settings/categoryLook.ts`, "einrichtung"). */
const SETUP_HUE = 'fern';

/**
 * Head of a step (settings identity v3.1): a compact tinted surface in the setup hue with the plate and the label. In
 * the questions it also carries "Frage n von m" and the step signature – one dot per question, the done ones filled in
 * the hue, the current one ringed; the track is the progress bar for assistive tech, the dots are decoration. The
 * steps after the questions have no count and no track: one measure only (QA round 8, E2).
 */
function StepHead({
  progress,
  label,
}: {
  progress?: { position: number; of: number };
  label: string;
}) {
  return (
    <HeadSurface
      className={styles.head}
      hue={SETUP_HUE}
      area="system"
      size="compact"
      testId="setup-head"
    >
      {/* The dialog title already says "Einrichtung": the eyebrow carries the position instead. */}
      <HeadEyebrow icon="checklist">{label}</HeadEyebrow>
      {progress ? (
        <div
          className={styles.track}
          role="progressbar"
          aria-label={t.setup.progressLabel}
          aria-valuemin={0}
          aria-valuemax={progress.of}
          aria-valuenow={progress.position}
        >
          {Array.from({ length: progress.of }, (_, i) => (
            <span
              key={i}
              className={styles.dot}
              data-state={
                i + 1 < progress.position
                  ? 'done'
                  : i + 1 === progress.position
                    ? 'current'
                    : 'open'
              }
              aria-hidden="true"
            />
          ))}
        </div>
      ) : null}
    </HeadSurface>
  );
}

interface Props {
  onClose: () => void;
  /** Open at this step (checklist link). */
  stepId?: string | null;
  /** Injectable for tests; defaults to all registered steps. */
  steps?: readonly SetupStepDef[];
}

/**
 * The setup assistant. Every "Weiter" writes that step on its own (via the step's registered
 * commit) and records it; closing at any point drops only the current, unconfirmed step.
 */
export function SetupWizard({ onClose, stepId, steps = allSetupSteps }: Props) {
  const stored = useSetupState();
  // No row yet (start migration not run): behave like a fresh, untouched setup.
  const state = stored === undefined ? undefined : (stored ?? initialState());
  const [ctx, setCtx] = useState<SetupCtx | null>(null);
  const [list, setList] = useState<SetupStepDef[] | null>(null);
  const [auto, setAuto] = useState<Set<string>>(new Set());
  const [pickedView, setView] = useState<View | null>(null);
  const [before, setBefore] = useState<View>('step');
  const [pickedIndex, setIndex] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [canContinue, setCanContinue] = useState(true);
  const [blockedReason, setBlockedReason] = useState<string | null>(null);
  // The step shows its own primary (U59): "Weiter" is secondary meanwhile.
  const [stepPrimary, setStepPrimary] = useState(false);
  const [quickIndex, setQuickIndex] = useState(0);
  const [overviewOpen, setOverviewOpen] = useState<boolean | null>(null);
  const commit = useRef<(() => Promise<void | 'skipped'>) | null>(null);
  const cancelled = useRef(false);
  const phone = useMediaQuery(PHONE_QUERY);

  // Load the applicable steps once.
  useEffect(() => {
    let live = true;
    void (async () => {
      const c = await buildSetupCtx();
      const applicable = await applicableSteps(steps, c);
      const done = await detectDone(applicable, c);
      if (!live) return;
      setCtx(c);
      setList(applicable);
      setAuto(done);
    })();
    return () => {
      live = false;
    };
  }, [steps]);

  // Where to begin: the checklist target, else the resume offer when there is progress.
  const target = list && stepId ? list.findIndex((s) => s.id === stepId) : -1;
  // A pause on the very first question (nothing answered yet) counts as progress too (council F2).
  const hasProgress =
    !!state && (state.doneSteps.length + state.skippedSteps.length > 0 || !!state.pausedAt);
  // A really empty installation gets the questions; everyone else (or a checklist link) the full list.
  const quickSteps = (list ?? []).filter((s) => (QUICK_IDS as readonly string[]).includes(s.id));
  const firstRun =
    quickSteps.length > 0 &&
    target < 0 &&
    !stepId &&
    !hasProgress &&
    state?.status === 'notStarted';
  const view: View =
    pickedView ?? (target < 0 && hasProgress ? 'start' : firstRun ? 'quick' : 'step');
  const index = pickedIndex ?? Math.max(0, target);

  const total = list?.length ?? 0;
  const counted = countedSteps(list ?? []);
  const inQuestions = view === 'quick' || (view === 'confirm' && before === 'quick');
  const step = inQuestions ? quickSteps[quickIndex] : list?.[index];
  const numberOf = (s: SetupStepDef) => counted.findIndex((c) => c.id === s.id) + 1;

  const requestClose = useCallback(() => {
    if (view === 'confirm') setView(before);
    else if (view === 'step' || view === 'quick') {
      setBefore(view);
      setView('confirm');
    } else onClose();
  }, [view, before, onClose]);

  useBackClose(true, requestClose);

  function go(next: number) {
    commit.current = null;
    setCanContinue(true);
    setBlockedReason(null);
    setError(false);
    if (next >= total) setView('summary');
    else {
      setIndex(Math.max(0, next));
      setView('step');
    }
  }

  async function onNext() {
    if (!step) return;
    // The first answer creates progress, which must not turn the questions into the resume view.
    if (view === 'quick') setView('quick');
    setBusy(true);
    setError(false);
    let outcome: void | 'skipped';
    const committed = commit.current !== null;
    try {
      outcome = await commit.current?.();
    } catch (e) {
      // Deliberately generic: a failing step must never echo values (or secrets) into the UI. The diagnostics log
      // keeps the error, sanitized (no values; Settings → Über Nemo → Diagnose exportieren).
      recordError(`setup ${step.id}`, e);
      setError(true);
      setBusy(false);
      return;
    }
    setBusy(false);
    if (cancelled.current) return;
    // In the questions the next open one is noted, so a reload (or "Fortsetzen") continues at it as a question
    // (QA round 8, E2) – also after "Zurück" to an answered question.
    const nextQuick =
      view === 'quick' && state
        ? quickSteps.slice(quickIndex + 1).find((q) => stepProgress(state, q.id) === 'open')
        : undefined;
    const at = nextQuick ? { step: nextQuick.id, quick: true } : undefined;
    // A failed progress write keeps the step with the error and "Weiter" usable (it used to fail silently: stuck).
    try {
      if (continueOutcome(step, committed, outcome) === 'skipped')
        await markStepSkipped(step.id, undefined, at);
      else await markStepDone(step.id, undefined, at);
    } catch (e) {
      recordError(`setup ${step.id} progress`, e);
      setError(true);
      return;
    }
    if (view === 'quick') nextQuestion();
    else go(index + 1);
  }

  /** After a question: the next one, or done – the rest lives on in the dashboard checklist. */
  function nextQuestion() {
    commit.current = null;
    setCanContinue(true);
    setBlockedReason(null);
    if (quickIndex + 1 < quickSteps.length) setQuickIndex(quickIndex + 1);
    else void finish();
  }

  async function onSkip() {
    if (!step) return;
    try {
      await markStepSkipped(step.id);
    } catch (e) {
      recordError(`setup ${step.id} skip`, e);
      setError(true);
      return;
    }
    go(index + 1);
  }

  /** "Alle Schritte ansehen": leave the questions for the full list, at the same step. */
  function showAll() {
    const at = step ? (list ?? []).findIndex((s) => s.id === step.id) : 0;
    commit.current = null;
    setCanContinue(true);
    setBlockedReason(null);
    setIndex(Math.max(0, at));
    setView('step');
  }

  /**
   * Leaving always closes, also when the pause cannot be saved: the dialog never stays open with `cancelled` set (every
   * "Weiter" would then do nothing, 2026-12-17). Unsaved, "Fortsetzen" opens at the last saved step.
   */
  async function leave(kind: 'later' | 'end') {
    cancelled.current = true;
    // The step on screen (also behind the "Unterbrechen?" question) is where "Fortsetzen" opens.
    const onScreen = view === 'step' || view === 'quick' || view === 'confirm' ? step : undefined;
    try {
      if (kind === 'later')
        await pauseSetup(
          undefined,
          onScreen ? { step: onScreen.id, quick: inQuestions } : undefined,
        );
      else await dismissSetup();
    } catch {
      // nothing to show: the dialog closes all the same
    }
    onClose();
  }

  async function finish() {
    try {
      await completeSetup();
    } catch {
      // the checklist offers the rest again; the dialog closes all the same
    }
    onClose();
  }

  const ready = !!list && !!ctx && !!state;

  let footer = null;
  let body;
  if (!ready) {
    body = <PageFallback />;
  } else if (view === 'confirm') {
    body = (
      <div className={styles.body} data-testid="setup-confirm">
        <h3 className={styles.stepTitle}>{t.setup.cancelTitle}</h3>
        <p className={styles.desc}>{t.setup.cancelText}</p>
        <div className={styles.actions}>
          <Button variant="primary" data-autofocus onClick={() => setView(before)}>
            {t.setup.keepGoing}
          </Button>
          <Button onClick={() => void leave('later')}>{t.setup.later}</Button>
          <Button onClick={() => void leave('end')}>{t.setup.end}</Button>
          <p className={styles.hint}>{t.setup.endHint}</p>
        </div>
      </div>
    );
  } else if (total === 0) {
    body = <p className={styles.desc}>{t.setup.noSteps}</p>;
  } else if (view === 'start') {
    const target = resumeTarget(list, state);
    const next = target?.step;
    const quickAt = target?.quick ? quickSteps.findIndex((q) => q.id === next?.id) : -1;
    const fresh = newSteps(list, state);
    body = (
      <div className={styles.body}>
        <h3 className={styles.stepTitle}>{t.setup.startTitle}</h3>
        <p className={styles.desc}>
          <ReadableText text={t.setup.startIntro} />
        </p>
        {fresh.length > 0 ? <Badge tone="accent">{t.setup.isNew}</Badge> : null}
        <div className={styles.actions}>
          {next ? (
            <Button
              variant="primary"
              data-autofocus
              onClick={() => {
                if (quickAt >= 0) {
                  setQuickIndex(quickAt);
                  setView('quick');
                } else go(list.findIndex((s) => s.id === next.id));
              }}
            >
              {t.setup.resumeAt(quickAt >= 0 ? quickTitle(next) : next.title)}
            </Button>
          ) : (
            <Button variant="primary" data-autofocus onClick={() => setView('summary')}>
              {t.setup.summaryTitle}
            </Button>
          )}
          <Button onClick={() => go(0)}>{t.setup.fromStart}</Button>
          <p className={styles.hint}>{t.setup.fromStartHint}</p>
        </div>
      </div>
    );
  } else if (view === 'summary') {
    const openSteps = counted.filter((s) => stepProgress(state, s.id, auto.has(s.id)) !== 'done');
    body = (
      <div className={styles.body} data-testid="setup-summary">
        <h3 className={styles.stepTitle}>{t.setup.summaryTitle}</h3>
        <p className={styles.desc}>
          <ReadableText text={t.setup.summaryIntro} />
        </p>
        {openSteps.length === 0 && counted.length > 0 ? (
          <EmptyState
            title={tSettingsV31.get().setup.doneTitle}
            motif={
              <Ring
                label={tSettingsV31.get().setup.doneTitle}
                parts={[{ label: '', share: 1 }]}
                size={5}
              />
            }
            testId="setup-done"
          >
            <p>{tSettingsV31.get().setup.doneLine}</p>
          </EmptyState>
        ) : null}
        {openSteps.length > 0 ? <p className={styles.meta}>{openLine(openSteps)}</p> : null}
        <ul className={styles.list}>
          {counted.map((s) => {
            const i = list.findIndex((x) => x.id === s.id);
            const p = stepProgress(state, s.id, auto.has(s.id));
            return (
              <li key={s.id} className={styles.row}>
                <span>
                  {s.title}{' '}
                  <Badge tone={p === 'done' ? 'accent' : 'neutral'}>
                    {p === 'done'
                      ? t.setup.statusDone
                      : p === 'skipped'
                        ? t.setup.statusSkipped
                        : t.setup.statusOpen}
                  </Badge>
                </span>
                {p !== 'done' ? (
                  <Button aria-label={`${s.title}: ${t.setup.openStep}`} onClick={() => go(i)}>
                    {t.setup.openStep}
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
    );
    footer = (
      <>
        <Button onClick={() => go(total - 1)}>{t.setup.back}</Button>
        <Button variant="primary" data-autofocus onClick={() => void finish()}>
          {t.setup.finish}
        </Button>
      </>
    );
  } else if (step && ctx) {
    const isQuick = view === 'quick';
    const quickText = t.setup.quick[step.id.replace('core.', '') as keyof typeof t.setup.quick];
    const position = isQuick ? quickIndex + 1 : numberOf(step);
    const of = quickSteps.length;
    const last = isQuick ? quickIndex + 1 >= quickSteps.length : index + 1 >= total;
    body = (
      <div className={styles.body} key={step.id}>
        {position > 0 ? (
          <StepHead
            progress={isQuick ? { position, of } : undefined}
            label={isQuick ? t.setup.questionOf(position, of) : t.setup.stepsLabel}
          />
        ) : null}
        <StepOverview
          items={isQuick ? quickSteps : counted}
          current={step.id}
          after={isQuick ? counted.filter((c) => !quickSteps.some((q) => q.id === c.id)) : []}
          open={overviewOpen ?? (isQuick && position === 1)}
          onToggle={setOverviewOpen}
          progressOf={(s) => stepProgress(state, s.id, auto.has(s.id))}
        />
        <h3 className={styles.stepTitle}>{isQuick && quickText ? quickText.title : step.title}</h3>
        <p className={styles.desc}>
          <ReadableText
            text={isQuick && quickText ? quickDescription(quickText, phone) : step.description}
          />
        </p>
        <Suspense fallback={<PageFallback />}>
          <StepPrimaryContext.Provider value={setStepPrimary}>
            <StepView
              step={step}
              ctx={ctx}
              mode={isQuick ? 'quick' : 'full'}
              registerCommit={(fn) => {
                commit.current = fn;
              }}
              setCanContinue={setCanContinue}
              setBlockedReason={setBlockedReason}
            />
          </StepPrimaryContext.Provider>
        </Suspense>
        {error ? (
          <p role="alert" className={styles.error}>
            {t.setup.commitFailed}
          </p>
        ) : null}
        <div className={styles.later}>
          <Button variant="ghost" onClick={() => void leave('later')} disabled={busy}>
            {t.setup.restLater}
          </Button>
          {isQuick ? (
            <Button variant="ghost" onClick={showAll} disabled={busy}>
              {t.setup.allSteps}
            </Button>
          ) : null}
        </div>
      </div>
    );
    footer = (
      <>
        {blockedReason && !canContinue ? (
          <p role="status" className={styles.blocked}>
            {blockedReason}
          </p>
        ) : null}
        <Button
          onClick={() => (isQuick ? setQuickIndex(Math.max(0, quickIndex - 1)) : go(index - 1))}
          disabled={(isQuick ? quickIndex === 0 : index === 0) || busy}
        >
          {t.setup.back}
        </Button>
        <span className={styles.footerGroup}>
          {isQuick ? null : (
            <Button onClick={() => void onSkip()} disabled={busy}>
              {t.setup.skip}
            </Button>
          )}
          <Button
            variant={stepPrimary ? 'secondary' : 'primary'}
            onClick={() => void onNext()}
            disabled={busy || !canContinue}
            data-testid="setup-next"
          >
            {last ? (isQuick ? t.setup.finishQuestions : t.setup.finish) : t.setup.next}
          </Button>
        </span>
      </>
    );
  }

  return (
    <Dialog open onClose={requestClose} title={t.setup.dialogTitle} variant="full" backHandled>
      <PageContainer variant="narrow">{body}</PageContainer>
      {/* U06: the way on stays on screen – a bar at the bottom edge the step scrolls under, on every screen size. */}
      {footer ? (
        <div className={styles.footer} data-testid="setup-footer">
          {footer}
        </div>
      ) : null}
    </Dialog>
  );
}
