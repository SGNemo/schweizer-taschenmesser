import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  createRouterProvider,
  loadAiConfig,
  providerRef,
  routerEntries,
  useAiConfig,
} from '@/core/ai/config';
import { useLocalModel } from '@/core/ai/local/state';
import { EFFORTS, type Effort } from '@/core/ai/providers/types';
import { downloadTextFile } from '@/core/backup/download';
import { availableManifests } from '@/core/modules/available';
import { activeManifests } from '@/core/modules/contributions';
import { loadModuleStates } from '@/core/modules/activation';
import type { Stored } from '@/core/db/types';
import { now } from '@/core/time/now';
import { today } from '@/core/time/dates';
import { settingsPath } from '@/core/settings/registry/paths';
import { t } from '@/strings';
import { tLegal } from '@/strings.legal';
import { Button, Checkbox, Dialog, Icon, IconButton, SelectField, TextArea, TextField } from '@/ui';
import { buildContext, contextModules } from '../context';
import {
  addQuestion,
  chooseProvider,
  deleteThread,
  dropLastAnswer,
  editQuestion,
  generateReply,
  messagesOf,
  type ChatErrorCode,
} from '../engine';
import { exportMarkdown } from '../logic';
import { threadRepo } from '../repo';
import type { ChatEngine, Thread } from '../schema';
import styles from '../chat.module.css';
import { MAX_TOKEN_OPTIONS as MAX_TOKEN_STRINGS } from '../settings';
import { chatKeyAction } from '../keys';
import { Markdown } from '../markdown';
import { useStickToBottom } from '../scroll';
import { MessageView } from './MessageView';

const c = t.chat;

export function ThreadView({ threadId, onBack }: { threadId: string; onBack: () => void }) {
  const thread = useLiveQuery(() => threadRepo.get(threadId), [threadId]);
  const legal = tLegal.use();
  const navigate = useNavigate();
  const messages = useLiveQuery(() => messagesOf(threadId), [threadId]);
  const [text, setText] = useState('');
  const [attach, setAttach] = useState(false);
  const [busy, setBusy] = useState(false);
  const [streaming, setStreaming] = useState('');
  const [error, setError] = useState<{ code: ChatErrorCode; detail?: string }>();
  const [preview, setPreview] = useState<{ question: string; context: string }>();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [renaming, setRenaming] = useState<string>();
  const [choosing, setChoosing] = useState<ProviderOption[]>();
  const [askExport, setAskExport] = useState(false);
  const [otherModel, setOtherModel] = useState<string[]>();
  const aiConfig = useAiConfig();
  const controller = useRef<AbortController | undefined>(undefined);
  const [editRequest, setEditRequest] = useState(0);
  // Follows the live answer only while the reader is at the bottom.
  const live = useStickToBottom<HTMLDivElement>(streaming, busy);

  useEffect(() => () => controller.current?.abort(), []);

  // Esc stops the answer; ↑ in the empty composer edits the last question.
  const lastQuestionId = messages?.findLast((m) => m.role === 'user')?.id;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inComposer = !!target?.closest('[data-chat-composer]');
      const action = chatKeyAction(e, {
        busy,
        dialogOpen: !!document.querySelector('dialog[open]'),
        composerEmpty: inComposer && (target as HTMLTextAreaElement).value === '',
        canEditLast: !!lastQuestionId,
        canCreate: false,
      });
      if (action === 'stop') {
        e.preventDefault();
        controller.current?.abort();
      } else if (action === 'editLast') {
        e.preventDefault();
        setEditRequest((n) => n + 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, lastQuestionId]);

  if (!thread || !messages) return null;

  /** `model`: "Mit anderem Modell neu generieren" – for this one answer, same provider. */
  async function reply(model?: string) {
    const ctl = new AbortController();
    controller.current = ctl;
    setBusy(true);
    setError(undefined);
    setStreaming('');
    await useLocalModel.getState().refresh();
    const provider = await createRouterProvider(await loadAiConfig());
    const result = await generateReply(threadId, {
      provider,
      signal: ctl.signal,
      ...(model ? { model } : {}),
      onToken: (piece) => setStreaming((s) => s + piece),
    });
    setBusy(false);
    setStreaming('');
    if (!result.ok && result.error !== 'aborted') {
      setError({ code: result.error, detail: result.detail });
    }
  }

  async function ask(question: string, context?: string) {
    await addQuestion(threadId, question, context);
    setText('');
    setAttach(false);
    await reply();
  }

  async function send() {
    const question = text.trim();
    if (!question || busy) return;
    if (attach && thread!.contextModules.length > 0) {
      const states = await loadModuleStates();
      const context = await buildContext(question, thread!.contextModules, {
        manifests: activeManifests(states),
        known: availableManifests(),
        today: today(),
      });
      // Nothing is sent before the user has seen it.
      setPreview({ question, context: context ?? '' });
      return;
    }
    await ask(question);
  }

  const providerName =
    aiConfig?.providers.find((p) => p.id === thread.providerId)?.label ||
    thread.providerLabel ||
    undefined;
  // Errors that come from the provider the chat is pinned to: the way out is an explicit choice.
  const fromProvider =
    !!error &&
    thread.engine === 'router' &&
    !['ai-off', 'no-engine', 'local-unavailable', 'no-thread', 'aborted'].includes(error.code) &&
    (!!thread.providerId || error.code === 'provider-paused');
  const paused = error?.code === 'provider-paused' ? error.detail : undefined;
  // Retrying cannot help while the provider is missing or the user's own limit holds.
  const canRetry = paused !== 'not-set-up' && paused !== 'limit';
  const choose = thread.providerId ? c.provider.choose : c.provider.pick;

  /** Only providers the router would really use (usable, key present), minus the current one. */
  async function openChooser() {
    const entries = await routerEntries(await loadAiConfig());
    setChoosing(
      entries
        .map(({ entry }) => ({
          id: entry.id,
          label: entry.label || entry.id,
          ref: providerRef(entry),
          mayTrain: entry.mayTrainOnInputs,
        }))
        .filter(
          (o) =>
            !(
              o.id === thread!.providerId &&
              (thread!.providerRef === undefined || o.ref === thread!.providerRef)
            ),
        ),
    );
  }

  function exportChat(withThinking: boolean) {
    void downloadTextFile(
      `${thread!.title.replace(/[^\w.-]+/g, '-').slice(0, 40) || 'chat'}.md`,
      exportMarkdown(
        thread!,
        messages!,
        { user: c.you, assistant: c.assistant, thinking: c.thinkingShown },
        withThinking,
      ),
      'text/markdown',
    );
  }

  const pinnedEntry = aiConfig?.providers.find((p) => p.id === thread.providerId);
  /** Models of the chat's own provider only: regenerating never moves the chat (AI1). */
  function modelsOfProvider(): string[] {
    const own = [
      thread!.model,
      pinnedEntry?.model,
      ...(pinnedEntry?.kind === 'anthropic' ? MODEL_SUGGESTIONS : []),
    ];
    return [...new Set(own.filter((m): m is string => !!m))];
  }

  const last = messages[messages.length - 1];
  const awaitingReply = last?.role === 'user' && !busy;
  const lastAnswerId = last?.role === 'assistant' ? last.id : undefined;

  return (
    <section aria-label={thread.title}>
      <div className={styles.head}>
        <IconButton label={c.back} onClick={onBack}>
          <Icon name="chevronLeft" size={20} />
        </IconButton>
        {renaming !== undefined ? (
          <form
            style={{ flex: 1 }}
            onSubmit={(e) => {
              e.preventDefault();
              const title = renaming.trim();
              if (title) void threadRepo.update(threadId, { title, autoTitle: false });
              setRenaming(undefined);
            }}
          >
            <TextField
              label={c.rename}
              labelHidden
              value={renaming}
              onChange={(e) => setRenaming(e.target.value)}
              data-autofocus
            />
          </form>
        ) : (
          <h2 className={styles.headTitle}>{thread.title}</h2>
        )}
        <IconButton label={c.rename} onClick={() => setRenaming(thread.title)}>
          <Icon name="edit" size={18} />
        </IconButton>
        <IconButton
          label={thread.pinned ? c.unpin : c.pin}
          onClick={() => void threadRepo.update(threadId, { pinned: !thread.pinned })}
        >
          <Icon name="pin" size={18} />
        </IconButton>
        <IconButton label={c.systemPrompt} onClick={() => setSettingsOpen(true)}>
          <Icon name="settings" size={18} />
        </IconButton>
        <IconButton
          label={c.export}
          onClick={() =>
            // Thinking goes into the export only when the user says so.
            messages.some((m) => m.thinking) ? setAskExport(true) : exportChat(false)
          }
        >
          <Icon name="download" size={18} />
        </IconButton>
        <IconButton
          label={thread.archived ? c.unarchive : c.archive}
          onClick={() => void threadRepo.update(threadId, { archived: !thread.archived })}
        >
          <Icon name="package" size={18} />
        </IconButton>
        <IconButton label={c.delete} onClick={() => setConfirmDelete(true)}>
          <Icon name="trash" size={18} />
        </IconButton>
      </div>

      <div className={styles.messages} aria-live="polite">
        {messages.map((m) => (
          <MessageView
            key={m.id}
            message={m}
            busy={busy}
            isLastAnswer={m.id === lastAnswerId}
            editRequest={m.id === lastQuestionId ? editRequest : 0}
            onRegenerate={() => void dropLastAnswer(threadId).then(() => reply())}
            onRegenerateWith={
              m.stage === 'cloud' && thread.engine === 'router' && thread.providerId && pinnedEntry
                ? () => setOtherModel(modelsOfProvider())
                : undefined
            }
            onEdit={(content) =>
              void editQuestion(threadId, m.id, content, now()).then(() => reply())
            }
          />
        ))}
        {busy && streaming ? (
          // The same safe renderer as a finished answer (no HTML, safe links); an open code fence stays a code block.
          <article className={styles.msg} data-testid="msg-streaming">
            <div className={styles.body}>
              <Markdown text={streaming} />
            </div>
          </article>
        ) : null}
        <div ref={live} aria-hidden="true" />
        {error ? (
          <div className={styles.error} role="alert" data-testid="chat-error">
            <span>
              {paused === 'not-set-up'
                ? c.provider.missing(providerName)
                : paused === 'limit'
                  ? c.provider.limit(providerName)
                  : paused !== undefined
                    ? c.provider.paused(providerName)
                    : (c.errors[error.code] ?? c.errors.fallback)}
            </span>
            {fromProvider ? (
              <Button
                variant={error.code === 'provider-paused' ? 'primary' : undefined}
                onClick={() => void openChooser()}
                data-testid="chat-choose-provider"
              >
                {choose}
              </Button>
            ) : null}
            {canRetry ? <Button onClick={() => void reply()}>{c.retry}</Button> : null}
          </div>
        ) : null}
        {awaitingReply && !error ? <Button onClick={() => void reply()}>{c.retry}</Button> : null}
      </div>

      <form
        className={styles.composer}
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <div className={styles.composerRow}>
          <TextArea
            label={c.placeholder}
            placeholder={c.placeholder}
            value={text}
            rows={2}
            data-chat-composer
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
            data-autofocus
          />
          {busy ? (
            <Button onClick={() => controller.current?.abort()}>{c.stop}</Button>
          ) : (
            <Button type="submit" variant="primary" disabled={!text.trim()}>
              {c.send}
            </Button>
          )}
        </div>
        {thread.contextModules.length > 0 ? (
          <Checkbox
            label={`${c.context.attach} – ${c.context.attachHint}`}
            checked={attach}
            onChange={(e) => setAttach(e.target.checked)}
          />
        ) : null}
        {thread.engine === 'router' ? (
          <div className={styles.usage} data-testid="chat-cloud-hint">
            <span>
              {legal.chat.cloudHint} {legal.chat.offHint}
            </span>{' '}
            <Button
              data-testid="chat-ai-off"
              onClick={() => void navigate(settingsPath('ki', 'ai-switch'))}
            >
              {legal.chat.offAction}
            </Button>
          </div>
        ) : null}
        <span className={styles.usage}>
          {c.usage(thread.tokensIn, thread.tokensOut, thread.costUsd, thread.tokensCached ?? 0)}
        </span>
      </form>

      {preview ? (
        <Dialog
          open
          onClose={() => setPreview(undefined)}
          title={c.context.previewTitle}
          footer={
            <>
              <Button onClick={() => setPreview(undefined)}>{c.cancel}</Button>
              <Button
                onClick={() => {
                  const q = preview.question;
                  setPreview(undefined);
                  void ask(q);
                }}
              >
                {c.context.previewWithout}
              </Button>
              {preview.context ? (
                <Button
                  variant="primary"
                  data-autofocus
                  onClick={() => {
                    const { question, context } = preview;
                    setPreview(undefined);
                    void ask(question, context);
                  }}
                >
                  {c.context.previewSend}
                </Button>
              ) : null}
            </>
          }
        >
          <p>
            {preview.context
              ? c.context.previewIntro(thread.engine === 'router')
              : c.context.nothing}
          </p>
          {preview.context ? (
            <pre className={styles.contextBox} data-testid="chat-context-preview">
              {preview.context}
            </pre>
          ) : null}
        </Dialog>
      ) : null}

      {choosing ? (
        <ChooseProvider
          options={choosing}
          title={thread.providerId ? c.provider.chooseTitle : c.provider.pickTitle}
          confirm={thread.providerId ? c.provider.chooseConfirm : c.provider.pickConfirm}
          none={thread.providerId ? c.provider.chooseNone : c.provider.pickNone}
          onOpenSettings={() => void navigate(settingsPath('ki', 'ai'))}
          onClose={() => setChoosing(undefined)}
          onChoose={(picked) => {
            setChoosing(undefined);
            chooseProvider(threadId, picked).then(
              () => reply(),
              () => setError({ code: 'invalid-response' }),
            );
          }}
        />
      ) : null}

      {askExport ? (
        <Dialog
          open
          onClose={() => setAskExport(false)}
          title={c.exportThinking.title}
          footer={
            <>
              <Button
                onClick={() => {
                  setAskExport(false);
                  exportChat(true);
                }}
              >
                {c.exportThinking.with}
              </Button>
              <Button
                variant="primary"
                data-autofocus
                onClick={() => {
                  setAskExport(false);
                  exportChat(false);
                }}
              >
                {c.exportThinking.without}
              </Button>
            </>
          }
        >
          <p>{c.exportThinking.body}</p>
        </Dialog>
      ) : null}

      {otherModel ? (
        <OtherModel
          models={otherModel}
          current={last?.role === 'assistant' ? last.model : undefined}
          provider={providerName ?? c.stageCloud}
          onClose={() => setOtherModel(undefined)}
          onPick={(model) => {
            setOtherModel(undefined);
            void dropLastAnswer(threadId).then(() => reply(model));
          }}
        />
      ) : null}

      {settingsOpen ? (
        <ThreadSettings thread={thread} onClose={() => setSettingsOpen(false)} />
      ) : null}

      <Dialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={c.deleteTitle}
        footer={
          <>
            <Button onClick={() => setConfirmDelete(false)}>{c.cancel}</Button>
            <Button
              variant="danger"
              onClick={() => void deleteThread(threadId).then(onBack)}
              data-testid="chat-delete-confirm"
            >
              {c.deleteConfirm}
            </Button>
          </>
        }
      >
        <p>{c.deleteBody}</p>
      </Dialog>
    </section>
  );
}

interface ProviderOption {
  id: string;
  label: string;
  ref: string;
  mayTrain: boolean;
}

/** "Anderen Anbieter wählen": only an explicit choice moves a chat (and its history) elsewhere. */
function ChooseProvider({
  options,
  title,
  confirm,
  none,
  onOpenSettings,
  onClose,
  onChoose,
}: {
  options: ProviderOption[];
  title: string;
  confirm: string;
  none: string;
  onOpenSettings: () => void;
  onClose: () => void;
  onChoose: (picked: ProviderOption) => void;
}) {
  const [picked, setPicked] = useState(options[0]?.id ?? '');
  const choice = options.find((o) => o.id === picked);
  return (
    <Dialog
      open
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button onClick={onClose}>{c.cancel}</Button>
          {options.length === 0 ? (
            <Button variant="primary" onClick={onOpenSettings}>
              {c.provider.openSettings}
            </Button>
          ) : null}
          {choice ? (
            <Button
              variant="primary"
              onClick={() => onChoose(choice)}
              data-testid="chat-choose-confirm"
            >
              {confirm}
            </Button>
          ) : null}
        </>
      }
    >
      {options.length === 0 ? (
        <p>{none}</p>
      ) : (
        <div className={styles.facts}>
          <p>{c.provider.chooseBody}</p>
          <SelectField
            label={c.provider.chooseField}
            value={picked}
            onChange={(e) => setPicked(e.target.value)}
          >
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.mayTrain ? c.provider.mayTrain(o.label) : o.label}
              </option>
            ))}
          </SelectField>
        </div>
      )}
    </Dialog>
  );
}

/** "Mit anderem Modell neu generieren": a model of the chat's own provider for this one answer. */
function OtherModel({
  models,
  current,
  provider,
  onClose,
  onPick,
}: {
  models: string[];
  current?: string;
  provider: string;
  onClose: () => void;
  onPick: (model: string) => void;
}) {
  const [model, setModel] = useState(models.find((m) => m !== current) ?? models[0] ?? '');
  const picked = model.trim().slice(0, 100);
  return (
    <Dialog
      open
      onClose={onClose}
      title={c.regenerateTitle}
      footer={
        <>
          <Button onClick={onClose}>{c.cancel}</Button>
          <Button
            variant="primary"
            disabled={!picked}
            onClick={() => onPick(picked)}
            data-testid="chat-regenerate-confirm"
          >
            {c.regenerateConfirm}
          </Button>
        </>
      }
    >
      <div className={styles.facts}>
        <p>{c.regenerateBody(provider)}</p>
        <TextField
          label={c.regenerateModel}
          value={model}
          maxLength={100}
          list="chat-regenerate-models"
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setModel(e.target.value)}
          data-autofocus
        />
        <datalist id="chat-regenerate-models">
          {models.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
      </div>
    </Dialog>
  );
}

/** Suggestions only (free text wins): model names change often, the Console has the full list. */
const MODEL_SUGGESTIONS = ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5'] as const;
const MAX_TOKEN_OPTIONS = MAX_TOKEN_STRINGS.map(Number);

/** Engine, agent options, own instruction and the modules this chat may read. */
function ThreadSettings({ thread, onClose }: { thread: Stored<Thread>; onClose: () => void }) {
  const states = useLiveQuery(() => loadModuleStates(), []);
  const modules = states ? contextModules(activeManifests(states)) : [];
  const [prompt, setPrompt] = useState(thread.systemPrompt ?? '');
  const [model, setModel] = useState(thread.model ?? '');
  return (
    <Dialog
      open
      onClose={() => {
        void threadRepo.update(thread.id, {
          systemPrompt: prompt.trim() || undefined,
          model: model.trim().slice(0, 100) || undefined,
        });
        onClose();
      }}
      title={c.systemPrompt}
    >
      <div className={styles.facts}>
        <SelectField
          label={c.engine}
          value={thread.engine}
          hint={thread.engine === 'local' ? c.engineHintLocal : c.engineHintRouter}
          onChange={(e) =>
            void threadRepo.update(thread.id, { engine: e.target.value as ChatEngine })
          }
        >
          <option value="router">{c.engineRouter}</option>
          <option value="local">{c.engineLocal}</option>
        </SelectField>
        {thread.engine === 'router' ? (
          <fieldset className={styles.modules} data-testid="chat-agent-options">
            <legend>{c.agent.title}</legend>
            <p className={styles.usage}>{c.agent.hint}</p>
            <TextField
              label={c.agent.model}
              hint={c.agent.modelHint}
              placeholder={c.agent.modelDefault}
              value={model}
              maxLength={100}
              list="chat-model-suggestions"
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => setModel(e.target.value)}
            />
            <datalist id="chat-model-suggestions">
              {MODEL_SUGGESTIONS.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
            <SelectField
              label={c.agent.effort}
              hint={c.agent.effortHint}
              value={thread.effort ?? ''}
              onChange={(e) =>
                void threadRepo.update(thread.id, {
                  effort: (e.target.value || undefined) as Effort | undefined,
                })
              }
            >
              <option value="">{c.agent.default}</option>
              {EFFORTS.map((level) => (
                <option key={level} value={level}>
                  {c.agent.effortLevel[level]}
                </option>
              ))}
            </SelectField>
            <Checkbox
              label={`${c.agent.thinking} – ${c.agent.thinkingHint}`}
              checked={!!thread.thinking}
              onChange={(e) =>
                void threadRepo.update(thread.id, { thinking: e.target.checked || undefined })
              }
            />
            <SelectField
              label={c.agent.maxTokens}
              hint={c.agent.maxTokensHint}
              value={String(thread.maxTokens ?? '')}
              onChange={(e) =>
                void threadRepo.update(thread.id, {
                  maxTokens: e.target.value ? Number(e.target.value) : undefined,
                })
              }
            >
              <option value="">{c.agent.default}</option>
              {MAX_TOKEN_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {c.agent.tokens(n)}
                </option>
              ))}
            </SelectField>
          </fieldset>
        ) : null}
        <TextArea
          label={c.systemPrompt}
          hint={c.systemPromptHint}
          value={prompt}
          rows={3}
          onChange={(e) => setPrompt(e.target.value)}
        />
        <fieldset className={styles.modules}>
          <legend>{c.context.title}</legend>
          <p className={styles.usage}>{c.context.hint}</p>
          {modules.map((m) => (
            <Checkbox
              key={m.id}
              label={m.name}
              checked={thread.contextModules.includes(m.id)}
              onChange={(e) =>
                void threadRepo.update(thread.id, {
                  contextModules: e.target.checked
                    ? [...thread.contextModules, m.id]
                    : thread.contextModules.filter((id) => id !== m.id),
                })
              }
            />
          ))}
        </fieldset>
      </div>
    </Dialog>
  );
}
