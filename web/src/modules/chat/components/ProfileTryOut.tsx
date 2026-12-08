import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import type { CatalogueModel } from '@/core/ai/local/catalogue';
import { useLocalModel } from '@/core/ai/local/state';
import { formatNumber } from '@/core/i18n/format';
import { tChat } from '@/strings.chat';
import { Button, Switch, TextArea } from '@/ui';
import { Markdown } from '../markdown';
import type { Profile } from '../schema';
import type { TryOut, TrySide } from './useTryOut';
import styles from './ProfileTryOut.module.css';

const MODELS = '/chat/models';

/** What stands before the first try: nothing (go), no model at all, the base model missing, the model loading. */
type Block = 'none' | 'no-model' | 'model-missing' | 'loading';

/**
 * „Ausprobieren“: one question to the profile as it stands in the form, optionally followed by the base model. The
 * answers are a live region (announced once written, not word by word); time and tokens under each.
 */
export function ProfileTryOut({
  profile,
  base,
  paramError,
  tryOut,
}: {
  /** The profile as typed (saved or not). */
  profile: Profile;
  base: CatalogueModel | undefined;
  /** Label of the first own number out of range: nothing is sent while there is one. */
  paramError?: string;
  tryOut: TryOut;
}) {
  const p = tChat.playground;
  const navigate = useNavigate();
  const [question, setQuestion] = useState('');
  const [compare, setCompare] = useState(false);
  const status = useLocalModel((s) => s.status);
  const busy = useLocalModel((s) => s.busy);
  const tryButton = useRef<HTMLButtonElement>(null);
  const wasRunning = useRef(false);

  // After a run the focus goes back to „Ausprobieren“ (the button „Abbrechen“ stood in its place).
  useEffect(() => {
    if (wasRunning.current && !tryOut.running) {
      const active = document.activeElement;
      if (!active || active === document.body) tryButton.current?.focus();
    }
    wasRunning.current = tryOut.running;
  }, [tryOut.running]);

  const installed = (file: string) => status?.models.some((m) => m.file === file) ?? false;
  const block: Block = !status
    ? 'none'
    : status.models.length === 0
      ? 'no-model'
      : !base || !installed(base.file)
        ? 'model-missing'
        : busy === 'load'
          ? 'loading'
          : 'none';
  const canRun = !!question.trim() && !paramError && (block === 'none' || block === 'loading');

  return (
    <section className={styles.pane} aria-label={p.tabTry} data-testid="profile-try">
      {block === 'no-model' ? (
        <div className={styles.note} data-testid="profile-try-no-model">
          <p>{p.noModel}</p>
          <Button onClick={() => void navigate(MODELS)}>{p.loadModel}</Button>
        </div>
      ) : null}
      {block === 'model-missing' ? (
        <div className={styles.note} data-testid="profile-try-model-missing">
          <p>{tChat.profile.modelMissing(base?.label ?? profile.baseModel)}</p>
          <Button onClick={() => void navigate(MODELS)}>{tChat.profile.openModels}</Button>
        </div>
      ) : null}
      {block === 'loading' ? (
        <p className={styles.note} role="status" data-testid="profile-try-loading">
          {p.loading}
        </p>
      ) : null}
      {paramError ? (
        <p className={styles.note} role="status" data-testid="profile-try-params">
          {p.paramError(paramError)}
        </p>
      ) : null}
      <TextArea
        label={p.tryQuestion}
        hint={p.tryHint}
        value={question}
        rows={3}
        data-testid="profile-try-question"
        onChange={(e) => setQuestion(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && canRun && !tryOut.running) {
            e.preventDefault();
            void tryOut.run(profile, question, compare);
          }
        }}
      />
      <Switch label={p.compare} checked={compare} onChange={setCompare} />
      <div className={styles.actions}>
        {tryOut.running ? (
          <Button onClick={tryOut.cancel} data-testid="profile-try-cancel">
            {p.cancel}
          </Button>
        ) : (
          <Button
            ref={tryButton}
            variant="primary"
            disabled={!canRun}
            onClick={() => void tryOut.run(profile, question, compare)}
            data-testid="profile-try-run"
          >
            {p.try}
          </Button>
        )}
      </div>
      {tryOut.profile ? (
        <Answer
          heading={p.sideProfile}
          side={tryOut.profile}
          testId="profile-try-answer"
          paramLabel={(field) => p.params[field] ?? field}
        />
      ) : null}
      {tryOut.base ? (
        <Answer
          heading={p.sideBase}
          side={tryOut.base}
          testId="profile-try-base"
          paramLabel={(field) => p.params[field] ?? field}
        />
      ) : null}
    </section>
  );
}

function Answer({
  heading,
  side,
  testId,
  paramLabel,
}: {
  heading: string;
  side: TrySide;
  testId: string;
  paramLabel: (field: string) => string;
}) {
  const p = tChat.playground;
  const writing = side.state === 'writing';
  return (
    <article className={styles.answer} data-testid={testId} data-state={side.state}>
      <h2 className={styles.answerHead}>{heading}</h2>
      {/* Announced once the answer is complete (`aria-busy` while it is written), not piece by piece. */}
      <div aria-live="polite" aria-busy={writing}>
        {side.state === 'waiting' ? <p className={styles.meta}>{p.waiting}</p> : null}
        {writing && !side.text ? <p className={styles.meta}>{p.writing}</p> : null}
        {(side.state === 'writing' || side.state === 'done' || side.state === 'stopped') &&
        side.text ? (
          <div className={styles.text}>
            <Markdown text={side.text} />
          </div>
        ) : null}
        {side.state === 'stopped' ? <p className={styles.meta}>{tChat.errors.aborted}</p> : null}
        {side.state === 'failed' ? (
          <p className={styles.meta} data-testid={`${testId}-error`}>
            {failureText(side, paramLabel)}
          </p>
        ) : null}
      </div>
      {side.state === 'done' ? (
        <p className={styles.meta} data-testid={`${testId}-figures`}>
          {p.figures(formatNumber(side.ms / 1000, { maximumFractionDigits: 1 }), side.tokens)}
        </p>
      ) : null}
    </article>
  );
}

function failureText(
  side: Extract<TrySide, { state: 'failed' }>,
  paramLabel: (field: string) => string,
): string {
  if (side.error === 'profile-params' && side.detail) {
    return tChat.playground.paramError(paramLabel(side.detail));
  }
  if (side.error === 'profile-model-missing') {
    return tChat.profile.modelMissing(side.model ?? '');
  }
  return tChat.errors[side.error] ?? tChat.errors.fallback ?? '';
}
