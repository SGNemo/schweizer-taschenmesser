import { useState } from 'react';
import { CaptureError, saveCapture } from '@/quickCapture/targets';
import { announceSaved } from '@/quickCapture/ui/announceSaved';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { Badge, Button, Icon, IconButton, Prose, TextArea } from '@/ui';
import type { Stored } from '@/core/db/types';
import { numberFormat } from '@/core/i18n/format';
import { Markdown } from '../markdown';
import type { Message } from '../schema';
import styles from '../chat.module.css';
import { tChat } from '@/strings.chat';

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

export function MessageView({
  message,
  busy,
  isLastAnswer,
  onRegenerate,
  onRegenerateWith,
  onEdit,
  onIncreaseLength,
  editRequest = 0,
}: {
  message: Stored<Message>;
  busy: boolean;
  isLastAnswer: boolean;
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

  return (
    <article
      className={[styles.msg, user ? styles.user : ''].join(' ')}
      data-testid={`msg-${message.role}`}
    >
      <div className={styles.msgHead}>
        <strong>{user ? tChat.you : tChat.assistant}</strong>
        {!user && message.stage ? (
          <Badge tone="neutral">
            {message.stage === 'local' ? (
              tChat.stageLocal
            ) : message.providerLabel && message.providerLabel.length > 24 ? (
              // Shortened on screen; the full name stays readable for screen readers and on hover.
              <span title={tChat.stageCloudBy(message.providerLabel)}>
                <span aria-hidden="true">
                  {tChat.stageCloudBy(`${message.providerLabel.slice(0, 23)}…`)}
                </span>
                <span className="sr-only">{tChat.stageCloudBy(message.providerLabel)}</span>
              </span>
            ) : message.providerLabel ? (
              tChat.stageCloudBy(message.providerLabel)
            ) : (
              tChat.stageCloud
            )}
          </Badge>
        ) : null}
        {user && message.context ? <Badge tone="neutral">{tChat.context.attached}</Badge> : null}
        <span className={styles.msgActions}>
          {!user ? (
            <>
              <IconButton label={tChat.copy} onClick={() => void copy(message.content)}>
                <Icon name="copy" size={16} />
              </IconButton>
              <IconButton label={tChat.saveAsNote} onClick={() => void saveAsNote(message.content)}>
                <Icon name="note" size={16} />
              </IconButton>
            </>
          ) : null}
          {user && !busy ? (
            <IconButton
              label={tChat.edit}
              onClick={() => {
                setDraft(message.content);
                setEditing(true);
              }}
            >
              <Icon name="edit" size={16} />
            </IconButton>
          ) : null}
          {!user && isLastAnswer && !busy ? (
            <IconButton label={tChat.regenerate} onClick={onRegenerate}>
              <Icon name="reset" size={16} />
            </IconButton>
          ) : null}
          {!user && isLastAnswer && !busy && onRegenerateWith ? (
            <IconButton label={tChat.regenerateWith} onClick={onRegenerateWith}>
              <Icon name="sparkles" size={16} />
            </IconButton>
          ) : null}
        </span>
      </div>
      {editing ? (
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
      ) : (
        <div className={styles.body}>
          {!user && message.thinking ? (
            <details className={styles.thinking} data-testid="msg-thinking">
              <summary>{tChat.thinkingShown}</summary>
              <p style={{ whiteSpace: 'pre-wrap' }}>{message.thinking}</p>
            </details>
          ) : null}
          {user ? (
            <p style={{ whiteSpace: 'pre-wrap' }}>{message.content}</p>
          ) : (
            <Prose>
              <Markdown text={message.content} renderCode={(code) => <CodeBlock code={code} />} />
            </Prose>
          )}
        </div>
      )}
      {!user && message.truncated && !editing ? (
        <p className={styles.truncatedHint} data-testid="msg-truncated">
          <span>{tChat.truncatedHint}</span>
          {onIncreaseLength ? (
            <Button variant="ghost" onClick={onIncreaseLength}>
              {tChat.increaseLength}
            </Button>
          ) : null}
        </p>
      ) : null}
      {meta ? (
        <p className={styles.usage} aria-label={tChat.answerMeta.label} data-testid="msg-meta">
          {meta}
        </p>
      ) : null}
    </article>
  );
}
