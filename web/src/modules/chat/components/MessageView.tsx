import { useState } from 'react';
import { CaptureError, saveCapture } from '@/quickCapture/targets';
import { announceSaved } from '@/quickCapture/ui/announceSaved';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { Button, Icon, IconButton, Prose, TextArea } from '@/ui';
import { costTier, modelPrice } from '@/core/ai/usage';
import type { Stored } from '@/core/db/types';
import { numberFormat } from '@/core/i18n/format';
import { Markdown } from '../markdown';
import type { Message } from '../schema';
import styles from '../chat.module.css';
import { tChat } from '@/strings.chat';
import { tierWord } from './SetupBadges';

/** Keeps an answer: first line as title, the whole text as body, in the notes (undo in the toast). */
async function saveAsNote(text: string): Promise<void> {
  const { toast } = useUiStore.getState();
  const first = text
    .split('\n')
    .map((l) => l.replace(/^[#>*\-\s]+/, '').trim())
    .find(Boolean);
  const title = (first ?? '').length > 60 ? `${(first ?? '').slice(0, 57)}…` : (first ?? '');
  try {
    void announceSaved(await saveCapture('note', { title, note: text }));
  } catch (e) {
    toast(e instanceof CaptureError && e.code === 'module-off' ? tChat.noteOff : tChat.noteFailed);
  }
}

async function copy(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    useUiStore.getState().toast(tChat.copied);
  } catch {
    /* clipboard not available: nothing to do */
  }
}

function CodeBlock({ code }: { code: string }) {
  return (
    <div className={styles.codeWrap}>
      <pre>
        <code>{code}</code>
      </pre>
      <IconButton label={tChat.copy} className={styles.codeCopy} onClick={() => void copy(code)}>
        <Icon name="copy" size={16} />
      </IconButton>
    </div>
  );
}

/** "Modell · Aufwand · Token · Cache-Anteil · Kosten" of a cloud answer; parts that are unknown are left out. */
export function answerMeta(message: Message): string | undefined {
  if (message.role !== 'assistant' || message.stage !== 'cloud') return undefined;
  const m = tChat.answerMeta;
  const int = numberFormat({ maximumFractionDigits: 0 });
  const parts: string[] = [];
  if (message.model) parts.push(message.model);
  if (message.effort) parts.push(m.effort(t.chat.agent.effortLevel[message.effort]));
  // The provider reported no figures: tokens and cost are unknown, never shown as 0.
  if (message.usageMissing) return parts.length > 0 ? parts.join(' · ') : undefined;
  if (message.tokensIn !== undefined && message.tokensOut !== undefined) {
    parts.push(m.tokens(int.format(message.tokensIn), int.format(message.tokensOut)));
  }
  if (message.tokensCached && message.tokensIn) {
    const share = numberFormat({ style: 'percent', maximumFractionDigits: 0 });
    parts.push(m.cached(share.format(message.tokensCached / message.tokensIn)));
  }
  if (message.costUsd !== undefined && message.costUsd > 0) {
    parts.push(
      m.cost(
        numberFormat({ minimumFractionDigits: 4, maximumFractionDigits: 4 }).format(
          message.costUsd,
        ),
      ),
    );
  }
  return parts.length > 0 ? parts.join(' · ') : undefined;
}

/** The provider's name on an answer, shortened on screen when long; the full name stays readable. */
function ProviderName({ label }: { label?: string }) {
  if (!label) return <>{tChat.stageCloud}</>;
  if (label.length <= 24) return <>{tChat.stageCloudBy(label)}</>;
  return (
    <span title={tChat.stageCloudBy(label)}>
      <span aria-hidden="true">{tChat.stageCloudBy(`${label.slice(0, 23)}…`)}</span>
      <span className="sr-only">{tChat.stageCloudBy(label)}</span>
    </span>
  );
}

/**
 * The quiet badge above an answer: `model · effort` with the model's cost class as a small dot (its word
 * for screen readers and on hover), or „Lokal“. On the chat's last cloud answer it opens „Mit anderem
 * Modell neu erzeugen“.
 */
function AnswerBadge({
  message,
  onRegenerateWith,
}: {
  message: Message;
  onRegenerateWith?: () => void;
}) {
  if (message.stage === 'local') {
    return (
      <span className={styles.answerBadge} data-tier="low" data-testid="msg-badge">
        <span className={styles.tierDot} aria-hidden="true" />
        {tChat.stageLocal}
      </span>
    );
  }
  const tier = message.model ? costTier(modelPrice(message.model)) : 'unknown';
  const effort = message.effort ? t.chat.agent.effortLevel[message.effort] : undefined;
  const provider = message.providerLabel
    ? tChat.stageCloudBy(message.providerLabel)
    : tChat.stageCloud;
  const content = (
    <>
      <span className={styles.tierDot} aria-hidden="true" />
      {message.model ? (
        <>
          <span>{[message.model, effort].filter(Boolean).join(' · ')}</span>
          <span className="sr-only">{`, ${tierWord(tier)}, `}</span>
          <span className="sr-only">{provider}</span>
        </>
      ) : (
        <ProviderName label={message.providerLabel} />
      )}
    </>
  );
  return onRegenerateWith ? (
    <button
      type="button"
      className={styles.answerBadge}
      data-tier={tier}
      data-testid="msg-badge"
      aria-haspopup="dialog"
      title={`${provider} · ${tChat.regenerateWith}`}
      onClick={onRegenerateWith}
    >
      {content}
      <span className="sr-only"> – {tChat.regenerateWith}</span>
      <Icon name="chevronDown" size={14} />
    </button>
  ) : (
    <span className={styles.answerBadge} data-tier={tier} data-testid="msg-badge" title={provider}>
      {content}
    </span>
  );
}

export function MessageView({
  message,
  busy,
  isLastAnswer,
  fresh = false,
  onRegenerate,
  onRegenerateWith,
  onEdit,
  onIncreaseLength,
  editRequest = 0,
}: {
  message: Stored<Message>;
  busy: boolean;
  isLastAnswer: boolean;
  /** Appeared after the chat was opened: fades in (the history present at the start does not move). */
  fresh?: boolean;
  onRegenerate: () => void;
  /** Only for the last cloud answer of a chat pinned to a provider. */
  onRegenerateWith?: () => void;
  onEdit: (text: string) => void;
  /** Opens the chat settings (answer length); offered under an answer that was cut off. */
  onIncreaseLength?: () => void;
  /** Counts up when ↑ in the empty composer asks to edit this question. */
  editRequest?: number;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);
  const [seenRequest, setSeenRequest] = useState(editRequest);
  /** The editor was opened by key: its field takes the focus once. */
  const [byKey, setByKey] = useState(false);
  // Adjusting state while rendering (React's pattern for "a prop changed"), no effect needed.
  if (editRequest !== seenRequest) {
    setSeenRequest(editRequest);
    if (editRequest > 0 && message.role === 'user') {
      setDraft(message.content);
      setEditing(true);
      setByKey(true);
    }
  }
  const user = message.role === 'user';
  const meta = answerMeta(message);
  const className = [styles.msg, user ? styles.user : styles.answer, fresh ? styles.fresh : '']
    .filter(Boolean)
    .join(' ');

  const editor = (
    <div
      className={styles.editor}
      ref={(el) => {
        // Once per opened editor (a fresh element each time), so typing never moves the caret.
        if (!el || !byKey || el.dataset.focused) return;
        el.dataset.focused = '1';
        const field = el.querySelector('textarea');
        field?.focus();
        field?.setSelectionRange(field.value.length, field.value.length);
      }}
    >
      <TextArea
        label={tChat.edit}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            setEditing(false);
          }
        }}
        rows={3}
      />
      <div>
        <Button
          variant="primary"
          disabled={!draft.trim()}
          onClick={() => {
            setEditing(false);
            onEdit(draft);
          }}
        >
          {tChat.editSave}
        </Button>{' '}
        <Button variant="ghost" onClick={() => setEditing(false)}>
          {tChat.cancel}
        </Button>
      </div>
    </div>
  );

  if (user) {
    return (
      <article className={className} data-testid="msg-user">
        <span className="sr-only">{tChat.you}</span>
        {editing ? (
          editor
        ) : (
          <>
            <div className={styles.bubble}>
              {message.context ? (
                <p className={styles.attached}>
                  <Icon name="file" size={14} />
                  {tChat.context.attached}
                </p>
              ) : null}
              <p className={styles.userText}>{message.content}</p>
            </div>
            {!busy ? (
              <div className={styles.userActions}>
                <IconButton
                  label={tChat.edit}
                  onClick={() => {
                    setDraft(message.content);
                    setEditing(true);
                  }}
                >
                  <Icon name="edit" size={16} />
                </IconButton>
              </div>
            ) : null}
          </>
        )}
      </article>
    );
  }

  return (
    <article className={className} data-testid="msg-assistant">
      <div className={styles.answerHead}>
        <span className="sr-only">{tChat.assistant}</span>
        {message.stage ? (
          <AnswerBadge
            message={message}
            onRegenerateWith={isLastAnswer && !busy ? onRegenerateWith : undefined}
          />
        ) : null}
      </div>
      <div className={styles.body}>
        {message.thinking ? (
          <details className={styles.thinking} data-testid="msg-thinking">
            <summary>{tChat.thinkingShown}</summary>
            <p className={styles.userText}>{message.thinking}</p>
          </details>
        ) : null}
        <Prose>
          <Markdown text={message.content} renderCode={(code) => <CodeBlock code={code} />} />
        </Prose>
      </div>
      {message.truncated ? (
        <p className={styles.truncatedHint} data-testid="msg-truncated">
          <span>{tChat.truncatedHint}</span>
          {onIncreaseLength ? (
            <Button variant="ghost" onClick={onIncreaseLength}>
              {tChat.increaseLength}
            </Button>
          ) : null}
        </p>
      ) : null}
      <div className={styles.answerActions}>
        <IconButton label={tChat.copy} onClick={() => void copy(message.content)}>
          <Icon name="copy" size={16} />
        </IconButton>
        <IconButton label={tChat.saveAsNote} onClick={() => void saveAsNote(message.content)}>
          <Icon name="note" size={16} />
        </IconButton>
        {isLastAnswer && !busy ? (
          <IconButton label={tChat.regenerate} onClick={onRegenerate}>
            <Icon name="reset" size={16} />
          </IconButton>
        ) : null}
      </div>
      {meta ? (
        <p className={styles.usage} aria-label={tChat.answerMeta.label} data-testid="msg-meta">
          {meta}
        </p>
      ) : null}
    </article>
  );
}
