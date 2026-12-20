import { useMemo, useState } from 'react';
import { CaptureError, saveCapture } from '@/quickCapture/targets';
import { announceSaved } from '@/quickCapture/ui/announceSaved';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { Button, Icon, IconButton, Prose, TextArea } from '@/ui';
import type { ProviderEntry } from '@/core/ai/config';
import { costTier } from '@/core/ai/usage';
import type { Stored } from '@/core/db/types';
import { Markdown } from '../markdown';
import { contextGoesTo } from '../logic';
import type { ChatEngine, Message } from '../schema';
import styles from '../chat.module.css';
import { tChat } from '@/strings.chat';
import { AnswerFigures } from './AnswerFigures';
import { tierWord } from './SetupBadges';
import { priceOfModel } from './useThreadSetup';
import { ProposalCard, type ProposalSource } from './ProposalCard';
import { ActionCard } from './ActionCard';
import { LookupCard } from './LookupCard';
import { lookupItem, lookupStatus, lookupSummary, type LookupItem } from '../lookupView';

const NO_PROPOSALS: readonly ProposalSource[] = [];
const NO_IDS: readonly string[] = [];
const ownId = (id: string) => id;

/**
 * The data a local question took along, as its lookup card: the text, modules that could not be read and what a
 * budget left out. `undefined` when there is nothing to show.
 */
function contextCard(
  message: Pick<Message, 'context' | 'contextNote'>,
  nameOf: (id: string) => string,
): { summary: string; items: LookupItem[]; status: string[] } | undefined {
  const note = message.contextNote;
  if (!message.context && !note?.failed?.length) return undefined;
  const modules = note?.modules ?? [];
  const names = modules.map(nameOf).join(', ');
  const items: LookupItem[] = [
    ...(message.context
      ? [{ heading: names || tChat.context.attached, text: message.context }]
      : []),
    ...(note?.failed ?? []).map((name) => ({
      heading: name,
      failedLine: tChat.context.failed(name),
    })),
  ];
  return {
    summary: modules.length ? lookupSummary([{ modules }], nameOf) : tChat.context.attached,
    items,
    status: [
      ...(note?.dropped ?? []).map((what) => tChat.context.dropped(what)),
      ...(message.context ? [tChat.access.stayed] : []),
    ],
  };
}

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
 * The quiet badge above an answer: `model · cost class · effort` with the cost class also as a small
 * dot, or „Lokal“. On the chat's last cloud answer it opens „Mit anderem
 * Modell neu erzeugen“.
 */
function AnswerBadge({
  message,
  entry,
  onRegenerateWith,
}: {
  message: Message;
  /** The chat's pinned provider entry: its own price counts for its own model. */
  entry?: ProviderEntry;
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
  const tier = message.model ? costTier(priceOfModel(message.model, entry)) : 'unknown';
  const effort = message.effort ? t.chat.agent.effortLevel[message.effort] : undefined;
  const provider = message.providerLabel
    ? tChat.stageCloudBy(message.providerLabel)
    : tChat.stageCloud;
  const content = (
    <>
      <span className={styles.tierDot} aria-hidden="true" />
      {message.model ? (
        <>
          <span>
            {[tChat.setup.model(message.model, tierWord(tier)), effort].filter(Boolean).join(' · ')}
          </span>
          <span className="sr-only">, </span>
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
  entry,
  onRegenerateWith,
  onEdit,
  onIncreaseLength,
  editRequest = 0,
  proposals = NO_PROPOSALS,
  engine,
  onTakeAsExample,
  nameOf = ownId,
  visible = NO_IDS,
}: {
  message: Stored<Message>;
  /** The thread's engine: a question's attached data went along only when it was previewed for this one. */
  engine: ChatEngine | null;
  busy: boolean;
  isLastAnswer: boolean;
  /** Appeared after the chat was opened: fades in (the history present at the start does not move). */
  fresh?: boolean;
  onRegenerate: () => void;
  /** The chat's pinned provider entry (prices the answer badge). */
  entry?: ProviderEntry;
  /** Only for the last cloud answer of a chat pinned to a provider. */
  onRegenerateWith?: () => void;
  onEdit: (text: string) => void;
  /** Opens the chat settings (answer length); offered under an answer that was cut off. */
  onIncreaseLength?: () => void;
  /** Counts up when ↑ in the empty composer asks to edit this question. */
  editRequest?: number;
  /** Modules attached to the chat that can take over an answer (a plan): a card when one recognises it. */
  proposals?: readonly ProposalSource[];
  /** „Als Beispiel übernehmen“ (PC app with profiles): opens the pair for editing. */
  onTakeAsExample?: () => void;
  /** A module id's name (lookup cards). */
  nameOf?: (id: string) => string;
  /** The chat's visible module ids now: a lookup of a module hidden since then reads greyed. */
  visible?: readonly string[];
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
  // Only under an answer, and each module's `detect` reads the text once per text (not on every render).
  const taking = useMemo(
    () =>
      message.role === 'assistant'
        ? proposals.filter((p) => p.source.proposal?.detect(message.content))
        : [],
    [message.role, message.content, proposals],
  );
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
        hint={message.context ? tChat.context.editNoData : undefined}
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

  // A local question's data (it stayed on the device) as a lookup card; data for another engine keeps its marker.
  const localCard =
    user &&
    (message.contextEngine ?? 'local') === 'local' &&
    (!message.context || contextGoesTo(message, engine))
      ? contextCard(message, nameOf)
      : undefined;

  if (user) {
    return (
      <article className={className} data-testid="msg-user">
        <span className="sr-only">{tChat.you}</span>
        {editing ? (
          editor
        ) : (
          // One row: the quiet edit button on the bubble's left, its centre on the bubble's last line.
          <div className={styles.userRow}>
            {!busy ? (
              <IconButton
                label={tChat.edit}
                className={styles.quietIcon}
                onClick={() => {
                  setDraft(message.content);
                  setEditing(true);
                }}
              >
                <Icon name="edit" size={16} />
              </IconButton>
            ) : null}
            <div className={styles.bubble}>
              {message.context && !localCard ? (
                <p className={styles.attached}>
                  <Icon name="file" size={14} />
                  {contextGoesTo(message, engine) ? tChat.context.attached : tChat.context.notSent}
                </p>
              ) : null}
              <p className={styles.userText}>{message.content}</p>
            </div>
          </div>
        )}
        {localCard ? <LookupCard {...localCard} /> : null}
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
            entry={entry}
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
        {message.content.trim() ? (
          <Prose>
            <Markdown text={message.content} renderCode={(code) => <CodeBlock code={code} />} />
          </Prose>
        ) : null}
      </div>
      {message.lookups?.length ? (
        <LookupCard
          summary={lookupSummary(message.lookups, nameOf)}
          items={message.lookups.map((l) => lookupItem(l, nameOf, visible))}
          status={lookupStatus(message)}
        />
      ) : message.capped ? (
        <p className={styles.usage}>{tChat.access.capped}</p>
      ) : null}
      {message.invalidProposal ? (
        <p className={styles.usage} data-testid="chat-invalid-proposal">
          {tChat.access.invalid}
        </p>
      ) : null}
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
      {/* One row: the quiet actions, then the figures' summary (it wraps below on a narrow screen); the
          opened figures run below the row. */}
      <div className={styles.answerFoot}>
        <div className={styles.answerActions}>
          <IconButton
            label={tChat.copy}
            className={styles.quietIcon}
            onClick={() => void copy(message.content)}
          >
            <Icon name="copy" size={16} />
          </IconButton>
          <IconButton
            label={tChat.saveAsNote}
            className={styles.quietIcon}
            onClick={() => void saveAsNote(message.content)}
          >
            <Icon name="note" size={16} />
          </IconButton>
          {onTakeAsExample && !busy ? (
            <IconButton
              label={tChat.takeExample.action}
              className={styles.quietIcon}
              onClick={onTakeAsExample}
              data-testid="msg-take-example"
            >
              <Icon name="plus" size={16} />
            </IconButton>
          ) : null}
          {isLastAnswer && !busy ? (
            <IconButton
              label={tChat.regenerate}
              className={styles.quietIcon}
              onClick={onRegenerate}
            >
              <Icon name="reset" size={16} />
            </IconButton>
          ) : null}
        </div>
        <AnswerFigures message={message} />
      </div>
      {message.proposal ? <ActionCard message={message} visible={visible} /> : null}
      {taking.map((p) => (
        <ProposalCard key={p.manifest.id} {...p} text={message.content} />
      ))}
    </article>
  );
}
