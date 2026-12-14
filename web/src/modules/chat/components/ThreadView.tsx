import { useLoadedAiSchemas } from '@/core/ai/loadSchemas';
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
import { getPlatform } from '@/core/platform';
import { getPreset } from '@/core/ai/providers/presets';
import { EFFORTS, type Effort } from '@/core/ai/providers/types';
import { testConnection, type ConnectionTest } from '@/core/ai/testConnection';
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
import {
  Button,
  Checkbox,
  Dialog,
  HeadSurface,
  Icon,
  IconButton,
  RowMenu,
  SelectField,
  Skeleton,
  TextArea,
  TextField,
} from '@/ui';
import { useModuleIdentity } from '@/core/modules/identityContext';
import { buildAttachment, contextModules } from '../context';
import { CHAT_CONTEXT_NEVER, useChatContext } from '@/core/modules/chatContext';
import type { ModuleManifest } from '@/core/modules/types';
import { estimateCostUsd } from '@/core/ai/usage';
import {
  addQuestion,
  chooseProvider,
  deleteThread,
  dropLastAnswer,
  editQuestion,
  generateReply,
  messagesOf,
  summarizeToNewChat,
  type ReplyFailure,
  type ReplyResult,
} from '../engine';
import { engineOf, gateOf, hasLocalRuntime, listProfiles } from '../profile';
import { CONTEXT_NOT_REPEATED, exportMarkdown } from '../logic';
import { entryOfThread, fittingModel } from '../providerChoice';
import { profileRepo, threadRepo } from '../repo';
import type { ChatEngine, Message, Thread } from '../schema';
import styles from '../chat.module.css';
import { MAX_TOKEN_OPTIONS as MAX_TOKEN_STRINGS } from '../settings';
import { chatKeyAction } from '../keys';
import { Markdown } from '../markdown';
import { useStickToBottom } from '../scroll';
import { ChatError, type ChatFailure } from './ChatError';
import { MessageView } from './MessageView';
import { ChatBalance } from './ChatBalance';
import { formatUsd } from './AnswerFigures';
import { SavingTip, useHiddenTips } from './SavingTip';
import { SetupBadges } from './SetupBadges';
import { TakeExampleDialog } from './TakeExampleDialog';
import { useThreadSetup } from './useThreadSetup';
import { useProposalSources } from './ProposalCard';
import { modelFits } from '@/core/ai/providers/models';
import type { ProviderEntry } from '@/core/ai/config';
import { tChat } from '@/strings.chat';
import { useSettings } from '@/core/settings/settings';
import { numberFormat } from '@/core/i18n/format';
import { useUiStore } from '@/stores/ui';
import { settings } from '../settings';
import { answerFigures, estimateTokens, savingTips } from '../tokens';

/** What the error card needs from a failed answer or summary. */
const failureOf = (result: ReplyFailure): ChatFailure => ({
  code: result.error,
  detail: result.detail,
  status: result.status,
  requestId: result.requestId,
  retryAfterMs: result.retryAfterMs,
  model: result.model,
});

/** A throw outside the engine's own answer (config, router, local model) as a failure the chat shows. */
const thrown = (e: unknown, signal: AbortSignal): ReplyFailure =>
  signal.aborted
    ? { ok: false, error: 'aborted' }
    : { ok: false, error: 'unavailable', detail: e instanceof Error ? e.message : String(e) };

export function ThreadView({
  threadId,
  onBack,
  onNewChat,
  onOpenThread,
  initialDraft,
  initialAttach = false,
}: {
  threadId: string;
  /** Text put into the composer when the chat opens (never sent by itself). */
  initialDraft?: string;
  /** „Daten anhängen“ starts on (a module opened this chat with its data attached). */
  initialAttach?: boolean;
  onBack: () => void;
  /** Starts a new chat (offered when a conversation got too long for the model). */
  onNewChat?: () => void;
  /** Opens another chat (the new one a summary started). */
  onOpenThread?: (id: string) => void;
}) {
  const thread = useLiveQuery(() => threadRepo.get(threadId), [threadId]);
  const legal = tLegal.use();
  const navigate = useNavigate();
  const messages = useLiveQuery(() => messagesOf(threadId), [threadId]);
  const [text, setText] = useState(initialDraft ?? '');
  const [attach, setAttach] = useState(initialAttach);
  const [busy, setBusy] = useState(false);
  const [streaming, setStreaming] = useState('');
  const [error, setError] = useState<ChatFailure>();
  const [preview, setPreview] = useState<{
    question: string;
    context: string;
    /** What a module's budget left out („Weggelassen, damit es passt: …“). */
    dropped: string[];
    /** Modules whose data could not be read just now (not „nothing found“). */
    failed: string[];
    /** The engine this preview was shown for: the data goes only there. */
    engine: Thread['engine'];
  }>();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [renaming, setRenaming] = useState<string>();
  const [choosing, setChoosing] = useState<ProviderOption[]>();
  const [askExport, setAskExport] = useState(false);
  const [otherModel, setOtherModel] = useState<string[]>();
  const [menuOpen, setMenuOpen] = useState(false);
  const [modelChoice, setModelChoice] = useState(false);
  /** Text arrived during the current answer (its stored message then needs no entrance of its own). */
  const [streamed, setStreamed] = useState(false);
  /** Ids present when the chat was opened (they never move) and those that appeared later and fade in. */
  const [motion, setMotion] = useState<{ known: Set<string>; fresh: Set<string> }>();
  const aiConfig = useAiConfig();
  const identity = useModuleIdentity();
  const setup = useThreadSetup(thread);
  const controller = useRef<AbortController | undefined>(undefined);
  /** An answer is being fetched (set at once, unlike `busy` which only shows after a render). */
  const replying = useRef(false);
  /** A question is being stored and answered: a second send meanwhile is ignored. */
  const asking = useRef(false);
  const [prefs, patchPrefs] = useSettings('module.chat', settings.schema, settings.defaults);
  const tipsOn = (prefs as { savingTips?: boolean } | undefined)?.savingTips === true;
  const hiddenTips = useHiddenTips(threadId);
  /** „Neuer Chat mit Zusammenfassung“: asked first, then running (Esc / Abbrechen stops it). */
  const [summary, setSummary] = useState<'confirm' | 'working'>();
  const summaryController = useRef<AbortController | undefined>(undefined);
  /** Which call the error card belongs to: its „Erneut versuchen“ repeats that one. */
  const [errorFrom, setErrorFrom] = useState<'reply' | 'summary'>('reply');
  const [editRequest, setEditRequest] = useState(0);
  // Follows the live answer only while the reader is at the bottom.
  const live = useStickToBottom<HTMLDivElement>(streaming, busy);
  const proposals = useProposalSources(thread?.contextModules ?? []);
  // A chat with a profile: on this device ready, or read-only (no runtime here, profile missing). The live query
  // reads the database only; whether the runtime is here comes from the model store.
  const profileId = thread?.profileId;
  const profileRow = useLiveQuery(
    async () => (profileId ? ((await profileRepo.get(profileId)) ?? null) : null),
    [profileId],
  );
  const localStatus = useLocalModel((st) => st.status);
  const localError = useLocalModel((st) => st.error);
  // „Als Beispiel übernehmen“: PC app with the runtime and at least one profile on this device.
  const canTakeExample = useLiveQuery(
    async () => (await hasLocalRuntime()) && (await listProfiles()).length > 0,
    [],
  );
  const [example, setExample] = useState<Stored<Message>>();
  useEffect(() => {
    if (profileId) void useLocalModel.getState().refresh();
  }, [profileId]);
  const gate = gateOf(
    profileId,
    getPlatform().localModel.supported,
    localStatus,
    profileRow,
    localError,
  );

  useEffect(
    () => () => {
      controller.current?.abort();
      summaryController.current?.abort();
    },
    [],
  );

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

  if (messages) {
    if (!motion) {
      setMotion({ known: new Set(messages.map((m) => m.id)), fresh: new Set() });
    } else {
      const unseen = messages.filter((m) => !motion.known.has(m.id));
      if (unseen.length > 0) {
        const known = new Set(motion.known);
        const fresh = new Set(motion.fresh);
        for (const m of unseen) {
          known.add(m.id);
          // A streamed answer already came in with its live text: its stored copy does not move again.
          if (m.role === 'user' || !(streamed || streaming)) fresh.add(m.id);
        }
        setMotion({ known, fresh });
      }
    }
  }

  if (!thread || !messages) return null;
  /** The engine that answers: a chat with a profile is the built-in model, whatever `engine` says. */
  const engine = engineOf(thread);
  /** A chat with a profile that cannot answer here (or not yet known): read-only, never another engine. */
  const readOnly = gate.kind !== 'none' && gate.kind !== 'ready';

  /** `model`: "Mit anderem Modell neu generieren" – for this one answer, same provider. */
  async function reply(model?: string) {
    // One answer at a time: a second call while one runs (double tap, Enter + click) would write the same answer twice.
    if (replying.current) return;
    replying.current = true;
    const ctl = new AbortController();
    controller.current = ctl;
    setBusy(true);
    setError(undefined);
    setStreaming('');
    setStreamed(false);
    // „Stoppen“ must free the chat even when a step that does not watch the signal (schemas, config, the shell)
    // hangs: the stop wins the race, the late result of the work is dropped (the engine stores nothing after a stop).
    const stopped = new Promise<ReplyResult>((resolve) => {
      const done = () => resolve({ ok: false, error: 'aborted' });
      if (ctl.signal.aborted) done();
      else ctl.signal.addEventListener('abort', done, { once: true });
    });
    // A throw before or around the engine (config, router, local model) must not leave the chat „busy“.
    const work = (async (): Promise<ReplyResult> => {
      await useLocalModel.getState().refresh();
      const provider = await createRouterProvider(await loadAiConfig());
      return generateReply(threadId, {
        provider,
        signal: ctl.signal,
        ...(model ? { model } : {}),
        onToken: (piece) => {
          if (ctl.signal.aborted) return;
          setStreaming((s) => s + piece);
          setStreamed(true);
        },
      });
    })().catch((e: unknown) => thrown(e, ctl.signal));
    let result: ReplyResult;
    try {
      result = await Promise.race([work, stopped]);
    } finally {
      replying.current = false;
      setBusy(false);
      setStreaming('');
    }
    if (!result.ok && result.error !== 'aborted') {
      setErrorFrom('reply');
      setError(failureOf(result));
    }
  }

  /** The chat's own engine summarises it once; the new chat with the summary opens. */
  async function summarize() {
    const ctl = new AbortController();
    summaryController.current = ctl;
    setSummary('working');
    setError(undefined);
    let result: Awaited<ReturnType<typeof summarizeToNewChat>>;
    try {
      await useLocalModel.getState().refresh();
      const provider = await createRouterProvider(await loadAiConfig());
      result = await summarizeToNewChat(threadId, { provider, signal: ctl.signal });
    } catch (e) {
      result = thrown(e, ctl.signal);
    } finally {
      summaryController.current = undefined;
      setSummary(undefined);
    }
    if (result.ok) {
      onOpenThread?.(result.threadId);
      return;
    }
    if (result.error !== 'aborted') {
      setErrorFrom('summary');
      setError(failureOf(result));
    }
  }

  function stopSummary() {
    summaryController.current?.abort();
    setSummary(undefined);
  }

  function tipsOff() {
    void patchPrefs({ savingTips: false });
    useUiStore.getState().toast(tChat.tips.offToast);
  }

  async function ask(question: string, context?: string, contextEngine?: Thread['engine']) {
    // A tip that was shown while this question was written has had its turn.
    if (tip === 'pricey-setup') hiddenTips.hide('pricey-setup');
    // The same question twice (Enter and click, two taps) is stored and answered once.
    if (asking.current || replying.current) return;
    asking.current = true;
    try {
      await addQuestion(threadId, question, context, contextEngine);
      setText('');
      // The switch keeps the user's choice (off stays off); without a ticked module there is nothing to attach.
      setAttach((a) => a && thread!.contextModules.length > 0);
      await reply();
    } finally {
      asking.current = false;
    }
  }

  async function send() {
    const question = text.trim();
    if (!question || busy || readOnly) return;
    if (attach && thread!.contextModules.length > 0) {
      const states = await loadModuleStates();
      const attachment = await buildAttachment(question, thread!.contextModules, {
        manifests: activeManifests(states),
        known: availableManifests(),
        today: today(),
        engine: engineOf(thread!),
        options: thread!.contextOptions ?? {},
      });
      // Nothing is sent before the user has seen it.
      setPreview({
        question,
        context: attachment?.text ?? '',
        dropped: attachment?.dropped ?? [],
        failed: attachment?.failed ?? [],
        engine: engineOf(thread!),
      });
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
    engine === 'router' &&
    !['ai-off', 'no-engine', 'local-unavailable', 'no-thread', 'aborted'].includes(error.code) &&
    (!!thread.providerId || error.code === 'provider-paused');
  const paused = error?.code === 'provider-paused' ? error.detail : undefined;
  // Retrying cannot help while the provider is missing or the user's own limit holds.
  const canRetry = paused !== 'not-set-up' && paused !== 'limit';
  const choose = thread.providerId ? tChat.provider.choose : tChat.provider.pick;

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
        { user: tChat.you, assistant: tChat.assistant, thinking: tChat.thinkingShown },
        withThinking,
      ),
      'text/markdown',
    );
  }

  const pinnedEntry = aiConfig?.providers.find((p) => p.id === thread.providerId);

  /**
   * "Verbindung testen" from the error card: the chat's own provider with exactly the model and
   * options this chat sends – but only `ping`, never a word of the conversation.
   */
  async function testThread(): Promise<ConnectionTest> {
    const entries = await routerEntries(await loadAiConfig());
    const found = entryOfThread(thread!, entries);
    if (!found) return { ok: false, code: 'not-configured' };
    return testConnection(found.entry, found.key, undefined, {
      model: fittingModel(thread!.model, found.entry),
      effort: thread!.effort,
      thinking: thread!.thinking,
    });
  }
  /** Models of the chat's own provider only: regenerating never moves the chat (AI1). */
  function modelsOfProvider(): string[] {
    return setup.models;
  }

  // Saving tips: at most one at a time, calm and optional (module setting `savingTips`).
  const lastAnswer = messages.findLast((m) => m.role === 'assistant');
  const tip = tipsOn
    ? savingTips({
        engine,
        messageCount: messages.length,
        lastAnswer,
        draft: text,
        // Data about to be attached: not a short question (its size shows in the preview).
        attachmentChars: attach && thread.contextModules.length > 0 ? [0] : [],
        price: setup.price,
        effort: setup.effort?.level,
      }).find((x) => x !== 'big-attachments' && !hiddenTips.isHidden(x))
    : undefined;
  const lastFigures = lastAnswer ? answerFigures(lastAnswer) : undefined;
  const historyShare =
    lastFigures?.kind === 'real' && lastFigures.split && lastFigures.input > 0
      ? lastFigures.split.history / lastFigures.input
      : 0;
  const bigAttachment =
    tipsOn &&
    !!preview?.context &&
    !hiddenTips.isHidden('big-attachments') &&
    savingTips({
      engine,
      messageCount: messages.length,
      draft: preview.question,
      attachmentChars: [preview.context.length],
    }).includes('big-attachments');
  const priceySetup =
    tip === 'pricey-setup' && setup.model
      ? tChat.tips.priceySetup(
          setup.model,
          setup.effort && (setup.effort.level === 'xhigh' || setup.effort.level === 'max')
            ? t.chat.agent.effortLevel[setup.effort.level]
            : undefined,
        )
      : undefined;

  /**
   * The preview's estimate before sending: this question, its attachment and the chat so far (chars / 3.5, two
   * significant digits); the price only for a known one, input only.
   */
  const estimateLine = (() => {
    if (!preview) return undefined;
    const chars =
      preview.question.length +
      preview.context.length +
      // Earlier attachments are not sent again, only a short marker (`toTurns`).
      messages.reduce(
        (n, m) => n + m.content.length + (m.context ? CONTEXT_NOT_REPEATED.length : 0),
        0,
      );
    const tokens = Number((chars / 3.5).toPrecision(2));
    const n = numberFormat({ maximumFractionDigits: 0 }).format(tokens);
    if (engine === 'local') return tChat.context.estimateLocal(n);
    const cost =
      setup.model && setup.price ? estimateCostUsd(setup.model, tokens, 0, setup.price) : undefined;
    return cost !== undefined
      ? tChat.context.estimateCloud(n, tChat.usageMonths.usd(formatUsd(cost)))
      : tChat.context.estimate(n);
  })();

  const last = messages[messages.length - 1];
  const awaitingReply = last?.role === 'user' && !busy;
  const lastAnswerId = last?.role === 'assistant' ? last.id : undefined;

  return (
    <section aria-label={thread.title}>
      <HeadSurface as="header" hue={identity?.hue} size="compact" className={styles.head}>
        <div className={styles.headRow}>
          <IconButton label={tChat.back} onClick={onBack}>
            <Icon name="chevronLeft" size={20} />
          </IconButton>
          {renaming !== undefined ? (
            <form
              className={styles.renameForm}
              onSubmit={(e) => {
                e.preventDefault();
                const title = renaming.trim();
                if (title) void threadRepo.update(threadId, { title, autoTitle: false });
                setRenaming(undefined);
              }}
            >
              <TextField
                label={tChat.rename}
                labelHidden
                value={renaming}
                onChange={(e) => setRenaming(e.target.value)}
                data-autofocus
              />
            </form>
          ) : (
            <h2 className={styles.headTitle}>{thread.title}</h2>
          )}
          <IconButton label={tChat.systemPrompt} onClick={() => setSettingsOpen(true)}>
            <Icon name="settings" size={18} />
          </IconButton>
          <RowMenu
            label={tChat.more}
            open={menuOpen}
            onOpenChange={setMenuOpen}
            items={[
              { id: 'rename', label: tChat.rename, onSelect: () => setRenaming(thread.title) },
              {
                id: 'pin',
                label: thread.pinned ? tChat.unpin : tChat.pin,
                onSelect: () => void threadRepo.update(threadId, { pinned: !thread.pinned }),
              },
              {
                id: 'export',
                label: tChat.export,
                // Thinking goes into the export only when the user says so.
                onSelect: () =>
                  messages.some((m) => m.thinking) ? setAskExport(true) : exportChat(false),
              },
              {
                id: 'archive',
                label: thread.archived ? tChat.unarchive : tChat.archive,
                onSelect: () => void threadRepo.update(threadId, { archived: !thread.archived }),
              },
              {
                id: 'delete',
                label: tChat.delete,
                danger: true,
                onSelect: () => setConfirmDelete(true),
              },
            ]}
          />
        </div>
        <SetupBadges
          thread={thread}
          profile={gate.kind === 'ready' ? gate.profile : undefined}
          threadId={threadId}
          setup={setup}
          modelOpen={modelChoice}
          onModelOpen={setModelChoice}
          onOtherModel={() => setSettingsOpen(true)}
          onPicked={() => hiddenTips.hide('pricey-setup')}
        />
      </HeadSurface>

      <div className={styles.messages} aria-live="polite">
        {messages.map((m) => (
          <MessageView
            key={m.id}
            message={m}
            engine={engine}
            entry={pinnedEntry}
            busy={busy || readOnly}
            fresh={!!motion?.fresh.has(m.id)}
            isLastAnswer={m.id === lastAnswerId}
            proposals={proposals}
            editRequest={m.id === lastQuestionId ? editRequest : 0}
            onRegenerate={() => void dropLastAnswer(threadId).then(() => reply())}
            onRegenerateWith={
              m.stage === 'cloud' && engine === 'router' && thread.providerId && pinnedEntry
                ? () => setOtherModel(modelsOfProvider())
                : undefined
            }
            onEdit={(content) =>
              void editQuestion(threadId, m.id, content, now()).then(() => reply())
            }
            onIncreaseLength={engine === 'router' ? () => setSettingsOpen(true) : undefined}
            onTakeAsExample={
              canTakeExample && m.role === 'assistant' && questionBefore(messages, m)
                ? () => setExample(m)
                : undefined
            }
          />
        ))}
        {busy && streaming ? (
          // The same safe renderer as a finished answer (no HTML, safe links); an open code fence stays a code block.
          <article
            className={`${styles.msg} ${styles.answer} ${styles.fresh}`}
            data-testid="msg-streaming"
          >
            <div className={styles.body}>
              <Markdown text={streaming} />
            </div>
          </article>
        ) : null}
        {busy && !streaming ? (
          // Waiting for the first word: three quiet lines where the answer will be.
          <div
            className={`${styles.msg} ${styles.answer} ${styles.fresh} ${styles.waiting}`}
            role="status"
            data-testid="chat-waiting"
          >
            <span className="sr-only">{tChat.waiting}</span>
            <Skeleton width="92%" height="0.875rem" />
            <Skeleton width="78%" height="0.875rem" />
            <Skeleton width="54%" height="0.875rem" />
          </div>
        ) : null}
        <div ref={live} aria-hidden="true" />
        {error ? (
          <ChatError
            error={error}
            providerName={providerName}
            model={thread.model || pinnedEntry?.model}
            ollamaHost={ollamaHostOf(pinnedEntry ?? setup.entry)}
            consoleUrl={pinnedEntry ? getPreset(pinnedEntry.preset).keyUrl : undefined}
            paused={paused}
            canRetry={canRetry}
            choose={fromProvider ? choose : undefined}
            onRetry={errorFrom === 'summary' ? () => setSummary('confirm') : () => void reply()}
            onChoose={() => void openChooser()}
            onOpenAiSettings={() => void navigate(settingsPath('ki', 'ai'))}
            onOpenChatSettings={engine === 'router' ? () => setSettingsOpen(true) : undefined}
            onNewChat={onNewChat}
            onOpenModels={() =>
              void navigate(`/chat/models?thread=${encodeURIComponent(threadId)}`)
            }
            onTest={engine === 'router' ? testThread : undefined}
          />
        ) : null}
        {awaitingReply && !error && !readOnly ? (
          <Button onClick={() => void reply()}>{tChat.retry}</Button>
        ) : null}
      </div>

      {tip === 'long-history' ? (
        <SavingTip
          tip="long-history"
          title={tChat.tips.longTitle}
          body={tChat.tips.longBody(
            numberFormat({ style: 'percent', maximumFractionDigits: 0 }).format(historyShare),
          )}
          action={{
            label: summary === 'working' ? tChat.tips.summaryWorking : tChat.tips.longAction,
            onClick: () => setSummary(summary ?? 'confirm'),
            // Not while an answer streams: both would store the chat's sums from a stale chat.
            disabled: busy,
          }}
          onHide={() => hiddenTips.hide('long-history')}
          onOff={tipsOff}
        />
      ) : null}

      {gate.kind === 'missing' || gate.kind === 'no-runtime' ? (
        <div className={styles.usage} data-testid="chat-profile-readonly">
          <p id="chat-profile-readonly" role="status">
            {gate.kind === 'missing' ? tChat.profile.missing : tChat.profile.noRuntime}
          </p>
          {onNewChat ? <Button onClick={onNewChat}>{tChat.profile.newWithout}</Button> : null}
        </div>
      ) : null}
      <form
        className={styles.composer}
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <div className={styles.composerRow}>
          <TextArea
            label={tChat.placeholder}
            labelHidden
            placeholder={tChat.placeholder}
            value={text}
            rows={2}
            disabled={readOnly}
            {...(gate.kind === 'missing' || gate.kind === 'no-runtime'
              ? { 'aria-describedby': 'chat-profile-readonly' }
              : {})}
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
            <Button onClick={() => controller.current?.abort()}>{tChat.stop}</Button>
          ) : (
            <Button type="submit" variant="primary" disabled={!text.trim() || readOnly}>
              {tChat.send}
            </Button>
          )}
        </div>
        {priceySetup ? (
          <SavingTip
            tip="pricey-setup"
            body={tChat.tips.priceyBody(priceySetup)}
            action={{ label: tChat.tips.priceyAction, onClick: () => setModelChoice(true) }}
            onHide={() => hiddenTips.hide('pricey-setup')}
            onOff={tipsOff}
          />
        ) : null}
        {thread.contextModules.length > 0 ? (
          <Checkbox
            label={`${tChat.context.attach} – ${tChat.context.attachHint}`}
            checked={attach}
            onChange={(e) => setAttach(e.target.checked)}
          />
        ) : null}
        {engine === 'router' ? (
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
        <ChatBalance thread={thread} />
      </form>

      {preview ? (
        <Dialog
          open
          onClose={() => setPreview(undefined)}
          title={tChat.context.previewTitle}
          footer={
            <>
              <Button onClick={() => setPreview(undefined)}>{tChat.cancel}</Button>
              <Button
                onClick={() => {
                  const q = preview.question;
                  setPreview(undefined);
                  void ask(q);
                }}
              >
                {tChat.context.previewWithout}
              </Button>
              {preview.context ? (
                <Button
                  variant="primary"
                  data-autofocus
                  onClick={() => {
                    const { question, context, engine: previewEngine } = preview;
                    setPreview(undefined);
                    void ask(question, context, previewEngine);
                  }}
                >
                  {tChat.context.previewSend}
                </Button>
              ) : null}
            </>
          }
        >
          {preview.context || preview.failed.length === 0 ? (
            <p>
              {preview.context
                ? tChat.context.previewIntro(preview.engine === 'router')
                : tChat.context.nothing}
            </p>
          ) : null}
          {preview.failed.map((name) => (
            <p key={name} data-testid="chat-context-failed">
              {tChat.context.failed(name)}
            </p>
          ))}
          {preview.context ? (
            <pre className={styles.contextBox} data-testid="chat-context-preview">
              {preview.context}
            </pre>
          ) : null}
          {preview.dropped.length > 0 ? (
            <p className={styles.usage} data-testid="chat-context-dropped">
              {tChat.context.dropped(preview.dropped.join(', '))}
            </p>
          ) : null}
          {estimateLine ? (
            <p className={styles.usage} data-testid="chat-context-estimate">
              {estimateLine}
            </p>
          ) : null}
          {bigAttachment ? (
            <SavingTip
              tip="big-attachments"
              body={tChat.tips.bigBody(
                numberFormat({ maximumFractionDigits: 0 }).format(
                  estimateTokens(preview.context.length),
                ),
              )}
              onHide={() => hiddenTips.hide('big-attachments')}
              onOff={tipsOff}
            />
          ) : null}
        </Dialog>
      ) : null}

      {choosing ? (
        <ChooseProvider
          options={choosing}
          title={thread.providerId ? tChat.provider.chooseTitle : tChat.provider.pickTitle}
          confirm={thread.providerId ? tChat.provider.chooseConfirm : tChat.provider.pickConfirm}
          none={thread.providerId ? tChat.provider.chooseNone : tChat.provider.pickNone}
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
          title={tChat.exportThinking.title}
          footer={
            <>
              <Button
                onClick={() => {
                  setAskExport(false);
                  exportChat(true);
                }}
              >
                {tChat.exportThinking.with}
              </Button>
              <Button
                variant="primary"
                data-autofocus
                onClick={() => {
                  setAskExport(false);
                  exportChat(false);
                }}
              >
                {tChat.exportThinking.without}
              </Button>
            </>
          }
        >
          <p>{tChat.exportThinking.body}</p>
        </Dialog>
      ) : null}

      {otherModel ? (
        <OtherModel
          models={otherModel}
          current={last?.role === 'assistant' ? last.model : undefined}
          provider={providerName ?? tChat.stageCloud}
          onClose={() => setOtherModel(undefined)}
          onPick={(model) => {
            setOtherModel(undefined);
            void dropLastAnswer(threadId).then(() => reply(model));
          }}
        />
      ) : null}

      {summary ? (
        <Dialog
          open
          onClose={stopSummary}
          title={tChat.tips.summaryTitle}
          footer={
            <>
              <Button onClick={stopSummary}>{tChat.cancel}</Button>
              <Button
                variant="primary"
                data-autofocus
                disabled={busy || summary === 'working'}
                aria-busy={summary === 'working' || undefined}
                data-testid="chat-summary-confirm"
                onClick={() => void summarize()}
              >
                {summary === 'working' ? tChat.tips.summaryWorking : tChat.tips.summaryConfirm}
              </Button>
            </>
          }
        >
          <p>{engine === 'local' ? tChat.tips.summaryBodyLocal : tChat.tips.summaryBody}</p>
        </Dialog>
      ) : null}

      {example ? (
        <TakeExampleDialog
          question={questionBefore(messages, example)?.content ?? ''}
          answer={example.content}
          withData={!!questionBefore(messages, example)?.context}
          profileId={gate.kind === 'ready' ? gate.profile.id : undefined}
          onClose={() => setExample(undefined)}
        />
      ) : null}

      {settingsOpen ? (
        <ThreadSettings
          thread={thread}
          localData={messages.some((m) => !!m.context && m.contextEngine !== 'router')}
          empty={messages.length === 0}
          profileName={gate.kind === 'ready' ? gate.profile.name : undefined}
          onNewChat={
            onNewChat
              ? () => {
                  setSettingsOpen(false);
                  onNewChat();
                }
              : undefined
          }
          onClose={() => setSettingsOpen(false)}
          onTicked={() => setAttach(true)}
        />
      ) : null}

      <Dialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={tChat.deleteTitle}
        footer={
          <>
            <Button onClick={() => setConfirmDelete(false)}>{tChat.cancel}</Button>
            <Button
              variant="danger"
              onClick={() => void deleteThread(threadId).then(onBack)}
              data-testid="chat-delete-confirm"
            >
              {tChat.deleteConfirm}
            </Button>
          </>
        }
      >
        <p>{tChat.deleteBody}</p>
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
          <Button onClick={onClose}>{tChat.cancel}</Button>
          {options.length === 0 ? (
            <Button variant="primary" onClick={onOpenSettings}>
              {tChat.provider.openSettings}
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
          <p>{tChat.provider.chooseBody}</p>
          <SelectField
            label={tChat.provider.chooseField}
            value={picked}
            onChange={(e) => setPicked(e.target.value)}
          >
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.mayTrain ? tChat.provider.mayTrain(o.label) : o.label}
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
      title={tChat.regenerateTitle}
      footer={
        <>
          <Button onClick={onClose}>{tChat.cancel}</Button>
          <Button
            variant="primary"
            disabled={!picked}
            onClick={() => onPick(picked)}
            data-testid="chat-regenerate-confirm"
          >
            {tChat.regenerateConfirm}
          </Button>
        </>
      }
    >
      <div className={styles.facts}>
        <p>{tChat.regenerateBody(provider)}</p>
        <TextField
          label={tChat.regenerateModel}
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

const MAX_TOKEN_OPTIONS = MAX_TOKEN_STRINGS.map(Number);

/** Where the chat's Ollama listens (`localhost:11434`), for "not reachable"; undefined for other providers. */
function ollamaHostOf(entry: ProviderEntry | undefined): string | undefined {
  if (entry?.kind !== 'ollama') return undefined;
  try {
    return new URL(entry.baseUrl || getPreset('ollama').baseUrl).host;
  } catch {
    return entry.baseUrl || undefined;
  }
}

/** Engine, agent options, own instruction and the modules this chat may read. */
function ThreadSettings({
  thread,
  onClose,
  onTicked,
  localData,
  empty,
  profileName,
  onNewChat,
}: {
  thread: Stored<Thread>;
  /** Questions of this chat carried data previewed for the local model (answers may quote it). */
  localData: boolean;
  /** The chat has no message yet: only then a profile can be chosen for it. */
  empty: boolean;
  /** Name of the chat's profile (ready on this device). */
  profileName?: string;
  /** „Neuer Chat ohne Profil“: leaving a profile means a new chat (the lock is never lifted in place). */
  onNewChat?: () => void;
  onClose: () => void;
  /** A module was ticked: the composer's „Daten anhängen“ turns on. */
  onTicked: () => void;
}) {
  useLoadedAiSchemas(true); // lazy assistant schemas (core/ai/scope.ts): load now, re-render once they arrived
  const states = useLiveQuery(() => loadModuleStates(), []);
  const modules = states ? contextModules(activeManifests(states)) : [];
  const [prompt, setPrompt] = useState(thread.systemPrompt ?? '');
  const [model, setModel] = useState(thread.model ?? '');
  // Only this provider's models: a name it cannot serve is named in the field and never stored.
  const setup = useThreadSetup(thread);
  const typed = model.trim().slice(0, 100);
  const wrong = !!typed && !!setup.entry && !modelFits(setup.entry, typed);
  const providerLabel = setup.entry ? setup.entry.label || setup.entry.id : '';
  const navigate = useNavigate();
  function close() {
    void threadRepo.update(thread.id, {
      // A chat with a profile takes its instruction from the profile: the own one stays as it was.
      ...(thread.profileId ? {} : { systemPrompt: prompt.trim() || undefined }),
      ...(wrong || thread.profileId ? {} : { model: typed || undefined }),
    });
    onClose();
  }
  /** To the profiles (playground): what was typed here is kept, as on closing. */
  const openProfiles = (to: string) => {
    close();
    void navigate(to);
  };
  return (
    <Dialog open onClose={close} title={tChat.systemPrompt}>
      <div className={styles.facts}>
        {thread.profileId ? (
          <ProfileLock
            profileName={profileName}
            onNewChat={onNewChat}
            onOpen={
              profileName
                ? () =>
                    openProfiles(
                      `/chat/playground?profile=${encodeURIComponent(thread.profileId!)}`,
                    )
                : undefined
            }
          />
        ) : (
          <EngineChoice
            thread={thread}
            empty={empty}
            onManage={() => openProfiles('/chat/playground')}
          />
        )}
        {!thread.profileId && thread.engine === 'router' && localData ? (
          <p className={styles.usage} role="status" data-testid="chat-earlier-data">
            {tChat.context.earlierData}
          </p>
        ) : null}
        {!thread.profileId && thread.engine === 'router' ? (
          <fieldset className={styles.modules} data-testid="chat-agent-options">
            <legend>{t.chat.agent.title}</legend>
            <p className={styles.usage}>{t.chat.agent.hint}</p>
            <TextField
              label={t.chat.agent.model}
              hint={t.chat.agent.modelHint}
              placeholder={t.chat.agent.modelDefault}
              value={model}
              maxLength={100}
              list="chat-model-suggestions"
              autoComplete="off"
              spellCheck={false}
              {...(wrong ? { error: t.chat.agent.modelWrong(typed, providerLabel) } : {})}
              onChange={(e) => setModel(e.target.value)}
            />
            <datalist id="chat-model-suggestions">
              {setup.models.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
            <SelectField
              label={t.chat.agent.effort}
              hint={t.chat.agent.effortHint}
              value={thread.effort ?? ''}
              onChange={(e) =>
                void threadRepo.update(thread.id, {
                  effort: (e.target.value || undefined) as Effort | undefined,
                })
              }
            >
              <option value="">{t.chat.agent.default}</option>
              {EFFORTS.map((level) => (
                <option key={level} value={level}>
                  {t.chat.agent.effortLevel[level]}
                </option>
              ))}
            </SelectField>
            <Checkbox
              label={`${t.chat.agent.thinking} – ${t.chat.agent.thinkingHint}`}
              checked={!!thread.thinking}
              onChange={(e) =>
                void threadRepo.update(thread.id, { thinking: e.target.checked || undefined })
              }
            />
            <SelectField
              label={t.chat.agent.maxTokens}
              hint={t.chat.agent.maxTokensHint}
              value={String(thread.maxTokens ?? '')}
              onChange={(e) =>
                void threadRepo.update(thread.id, {
                  maxTokens: e.target.value ? Number(e.target.value) : undefined,
                })
              }
            >
              <option value="">{t.chat.agent.default}</option>
              {MAX_TOKEN_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {t.chat.agent.tokens(n)}
                </option>
              ))}
            </SelectField>
          </fieldset>
        ) : null}
        {thread.profileId ? (
          <p className={styles.usage}>{tChat.profile.instructionsFromProfile}</p>
        ) : (
          <TextArea
            label={tChat.systemPrompt}
            hint={tChat.systemPromptHint}
            value={prompt}
            rows={3}
            onChange={(e) => setPrompt(e.target.value)}
          />
        )}
        <fieldset className={styles.modules}>
          <legend>{tChat.context.title}</legend>
          <p className={styles.usage}>{tChat.context.hint}</p>
          {!thread.profileId && thread.engine === 'router' ? (
            <p className={styles.usage}>{tChat.context.cloudModules}</p>
          ) : null}
          {modules.map((m) => (
            <div key={m.id}>
              <Checkbox
                label={m.name}
                checked={thread.contextModules.includes(m.id)}
                onChange={(e) => {
                  if (e.target.checked) onTicked();
                  void threadRepo.update(thread.id, {
                    contextModules: e.target.checked
                      ? [...thread.contextModules, m.id]
                      : thread.contextModules.filter((id) => id !== m.id),
                  });
                }}
              />
              {thread.contextModules.includes(m.id) && m.contributions?.chatContext ? (
                <ContextOptions thread={thread} manifest={m} />
              ) : null}
            </div>
          ))}
        </fieldset>
      </div>
    </Dialog>
  );
}

/** The question an answer replied to: the closest user message before it. */
function questionBefore(
  messages: readonly Stored<Message>[],
  answer: Stored<Message>,
): Stored<Message> | undefined {
  const at = messages.findIndex((m) => m.id === answer.id);
  for (let i = at - 1; i >= 0; i--) if (messages[i]!.role === 'user') return messages[i];
  return undefined;
}

/** A chat with a profile: the engine is fixed; leaving the profile starts a new chat. */
function ProfileLock({
  profileName,
  onNewChat,
  onOpen,
}: {
  profileName?: string;
  onNewChat?: () => void;
  /** „Profil öffnen“: the profile in the playground (only when it is on this device). */
  onOpen?: () => void;
}) {
  return (
    <div data-testid="chat-profile-lock">
      <p>
        <strong>{tChat.engine}:</strong>{' '}
        {profileName ? tChat.profile.option(profileName) : t.chat.engineLocal}
      </p>
      <p className={styles.usage}>{tChat.profile.locked}</p>
      {onOpen || onNewChat ? (
        <div className={styles.profileActions}>
          {onOpen ? (
            <Button variant="ghost" onClick={onOpen} data-testid="chat-profile-open">
              {tChat.playground.open}
            </Button>
          ) : null}
          {onNewChat ? <Button onClick={onNewChat}>{tChat.profile.newWithout}</Button> : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * The engine of a chat without a profile: providers or the built-in model, and – only for a new, empty chat on a
 * device with the runtime – the profiles on this device. Picking one presets the chat from the profile (base model,
 * module data); from then on the choice is locked.
 */
function EngineChoice({
  thread,
  empty,
  onManage,
}: {
  thread: Stored<Thread>;
  empty: boolean;
  /** „Profile verwalten“: to the playground (PC app only). */
  onManage: () => void;
}) {
  const runtime = useLiveQuery(() => hasLocalRuntime(), []);
  const profiles = useLiveQuery(
    async () => (empty && (await hasLocalRuntime()) ? listProfiles() : []),
    [empty],
  );
  async function choose(value: string) {
    if (!value.startsWith(PROFILE_VALUE)) {
      await threadRepo.update(thread.id, { engine: value as ChatEngine });
      return;
    }
    const profile = profiles?.find((p) => p.id === value.slice(PROFILE_VALUE.length));
    if (!profile) return;
    await threadRepo.update(thread.id, {
      engine: 'local',
      profileId: profile.id,
      localModel: profile.baseModel,
      // Defence in depth: the profile schema already refuses the vault; a chat never takes it, whatever a row holds.
      contextModules: profile.contextModules.filter((id) => !CHAT_CONTEXT_NEVER.includes(id)),
      contextOptions: profile.contextOptions ? { ...profile.contextOptions } : undefined,
    });
  }
  const select = (
    <SelectField
      label={tChat.engine}
      value={thread.engine}
      hint={thread.engine === 'local' ? tChat.engineHintLocal : tChat.engineHintRouter}
      onChange={(e) => void choose(e.target.value)}
    >
      <option value="router">{t.chat.engineRouter}</option>
      <option value="local">{t.chat.engineLocal}</option>
      {profiles?.map((p) => (
        <option key={p.id} value={`${PROFILE_VALUE}${p.id}`}>
          {tChat.profile.option(p.name)}
        </option>
      ))}
    </SelectField>
  );
  if (!runtime) return select;
  return (
    <div>
      {select}
      <Button variant="ghost" onClick={onManage} data-testid="chat-profiles-manage">
        {tChat.playground.manage}
      </Button>
    </div>
  );
}

const PROFILE_VALUE = 'profile:';

/** The switches of an attached module's chat context under its box: all off by default, each with what „off“ keeps. */
function ContextOptions({
  thread,
  manifest,
}: {
  thread: Stored<Thread>;
  manifest: ModuleManifest;
}) {
  const source = useChatContext(manifest);
  const on = thread.contextOptions?.[manifest.id] ?? [];
  if (!source?.options?.length) return null;
  return (
    <div className={styles.contextOptions}>
      {source.options.map((o) => (
        <Checkbox
          key={o.id}
          label={o.label()}
          description={o.hint()}
          checked={on.includes(o.id)}
          onChange={(e) =>
            void threadRepo.update(thread.id, {
              contextOptions: {
                ...thread.contextOptions,
                [manifest.id]: e.target.checked
                  ? [...on.filter((id) => id !== o.id), o.id]
                  : on.filter((id) => id !== o.id),
              },
            })
          }
        />
      ))}
    </div>
  );
}
