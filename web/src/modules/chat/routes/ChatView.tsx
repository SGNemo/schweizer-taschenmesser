import { useLoadedAiSchemas } from '@/core/ai/loadSchemas';
import { aiSchemasPending } from '@/core/ai/scope';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useAiOn } from '@/core/ai/switch';
import { useModuleStates } from '@/core/modules/activation';
import { activeManifests } from '@/core/modules/contributions';
import { useSettings } from '@/core/settings/settings';
import { useSettled } from '@/core/status/settled';
import { now } from '@/core/time/now';
import { t } from '@/strings';
import {
  Badge,
  Button,
  EmptyState,
  Icon,
  ItemList,
  ItemRow,
  PageAction,
  PageHeader,
  TextField,
} from '@/ui';
import { SignatureMark } from '@/ui/identity';
import { SetupEmpty, SetupHint, useChatSetup } from '../components/SetupHint';
import { StartDataMenu } from '@/core/importer/StartDataMenu';
import { ThreadView } from '../components/ThreadView';
import { chatKeyAction } from '../keys';
import { contextModules } from '../context';
import { agentDefaults, threadUsage, expiredThreads, searchThreads, sortThreads } from '../logic';
import { engineOf } from '../profile';
import { messageRepo, threadRepo } from '../repo';
import { settings } from '../settings';
import styles from '../chat.module.css';
import { tChat } from '@/strings.chat';
import { tAi } from '@/strings.ai';

export default function ChatPage() {
  const schemas = useLoadedAiSchemas(true); // lazy assistant schemas (core/ai/scope.ts): load now, re-render once they arrived
  const [params, setParams] = useSearchParams();
  const [prefs] = useSettings('module.chat', settings.schema, settings.defaults);
  const aiOn = useAiOn();
  const setup = useChatSetup();
  // 0b-8: the set-up state replaces or heads the chat and needs two reads (AI config, local model); the chat is painted once
  // they are back (at most 1.5 s), so the hint never pushes the search and the list down.
  const setupRead = useSettled(setup !== undefined);
  const threads = useLiveQuery(() => threadRepo.active().toArray(), []);
  const messages = useLiveQuery(() => messageRepo.active().toArray(), []);
  const [query, setQuery] = useState('');
  const [archived, setArchived] = useState(false);
  const creating = useRef(false);
  /** False once the page is gone: a chat created after an await is then not opened (no state on an unmounted page). */
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const states = useModuleStates();
  const navigate = useNavigate();
  /** The chat a module just opened with its data attached: its composer starts prefilled, „Daten anhängen“ on. */
  const [attached, setAttached] = useState<string>();
  const selected = params.get('t');
  const keepDays = Number((prefs as { keepDays?: string } | undefined)?.keepDays ?? 0);
  const defaultEngine =
    (prefs as { defaultEngine?: 'local' | 'router' } | undefined)?.defaultEngine ?? 'router';

  // comfort-allow-delete: retention clean-up, not a user delete.
  // Old, unpinned chats go when the module is opened (setting "Alte Chats löschen nach").
  useEffect(() => {
    if (!threads || !messages || keepDays <= 0) return;
    const old = expiredThreads(threads, keepDays, now());
    if (old.length === 0) return;
    const ids = new Set(old.map((x) => x.id));
    void messageRepo.removeMany(messages.filter((m) => ids.has(m.threadId)).map((m) => m.id));
    void threadRepo.removeMany([...ids]);
  }, [threads, messages, keepDays]);

  /** A new chat; `attach`: a module whose data it may read from the start (`?attach=`). */
  function newThread(attach?: string) {
    return threadRepo.create({
      title: tChat.newChat,
      autoTitle: true,
      pinned: false,
      archived: false,
      engine: defaultEngine,
      contextModules: attach ? [attach] : [],
      tokensIn: 0,
      tokensOut: 0,
      costUsd: 0,
      ...agentDefaults(prefs),
    });
  }

  async function create() {
    const row = await newThread();
    setParams({ t: row.id }, { replace: false });
  }

  // Ctrl+N / Alt+N: a new chat, from the list and from an open chat.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const action = chatKeyAction(e, {
        busy: false,
        dialogOpen: !!document.querySelector('dialog[open]'),
        composerEmpty: false,
        canEditLast: false,
        canCreate: aiOn && !!prefs && setup?.needed !== true && !creating.current,
      });
      if (action !== 'newChat') return;
      e.preventDefault();
      creating.current = true;
      void create().finally(() => {
        creating.current = false;
      });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // `?attach=<module>` („Mit KI planen …“): a chat with that module attached – only a module the chat may offer (never
  // the vault), only when a chat may be created at all (as Ctrl+N). The newest empty chat with exactly this module is
  // used again instead of another one. Nothing is sent: the question waits in the composer, the preview comes first.
  const attachParam = params.get('attach');
  const newParam = params.get('new');
  // The effects below start once the data has arrived, not on every new array: the flags are their trigger.
  const [hasThreads, hasMessages, hasPrefs, hasStates, hasSetup] = [
    threads,
    messages,
    prefs,
    states,
    setup,
  ].map(Boolean);
  useEffect(() => {
    if (!attachParam || !threads || !messages || !prefs || !states || !setup) return;
    if (creating.current) return;
    // Not loaded yet is not "not allowed": wait for the schemas instead of dropping the param.
    if (aiSchemasPending(activeManifests(states))) return;
    const allowed = contextModules(activeManifests(states)).some((m) => m.id === attachParam);
    if (!allowed || !aiOn || setup.needed) {
      setParams({}, { replace: true });
      return;
    }
    const open = (id: string) => {
      setAttached(id);
      // Replaces `?attach=`: the param is used once.
      setParams({ t: id }, { replace: true });
    };
    const asked = new Set(messages.map((m) => m.threadId));
    const empty = threads
      .filter(
        (x) =>
          !x.archived &&
          !asked.has(x.id) &&
          x.contextModules.length === 1 &&
          x.contextModules[0] === attachParam,
      )
      .sort((a, b) => b.createdAt - a.createdAt)[0];
    if (empty) {
      open(empty.id);
      return;
    }
    creating.current = true;
    void newThread(attachParam)
      .then((row) => {
        if (mounted.current) open(row.id);
      })
      .finally(() => {
        creating.current = false;
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per `?attach=` and when the data it needs has arrived (the Boolean flags); it reads that render's values
  }, [attachParam, hasThreads, hasMessages, hasPrefs, hasStates, hasSetup, aiOn, schemas]);

  // `?new=1` (quick add) starts a chat.
  useEffect(() => {
    if (params.get('new') && threads && prefs && !creating.current) {
      creating.current = true;
      void create().finally(() => {
        creating.current = false;
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one chat per `?new=1`, once the data has arrived; `create` is read at that render
  }, [newParam, hasThreads, hasPrefs]);

  const shown = useMemo(
    () =>
      sortThreads(
        searchThreads(
          (threads ?? []).filter((x) => x.archived === archived),
          messages ?? [],
          query,
        ),
      ),
    [threads, messages, query, archived],
  );

  // Nothing here at all (not: a search without a hit, or an empty archive).
  const isEmpty = !!threads && threads.length === 0;

  if (!aiOn) {
    return (
      <>
        <PageHeader title={tChat.title} />
        <EmptyState
          title={tChat.aiOff}
          testId="chat-empty"
          motif={<SignatureMark id="bubble" size={64} />}
        />
      </>
    );
  }

  if (selected && threads?.some((x) => x.id === selected)) {
    return (
      <>
        <SetupHint setup={setup} threadId={selected} />
        {setupRead ? (
          <ThreadView
            // A fresh view per chat: its entrance memory and tips belong to that chat.
            key={selected}
            threadId={selected}
            {...(attached === selected
              ? { initialDraft: tChat.context.attachPrefill, initialAttach: true }
              : {})}
            onBack={() => setParams({}, { replace: true })}
            onNewChat={() => void create()}
            onOpenThread={(id) => setParams({ t: id }, { replace: false })}
          />
        ) : (
          <div aria-busy="true" data-testid="chat-reading" />
        )}
      </>
    );
  }

  // No AI yet (QA 8 D3 §4, T4-O21): the page is the set-up empty state and "Neuer Chat" is not shown (a chat could not
  // answer); the page then declares no action, so the phone's plus is never a greyed-out button.
  const needsSetup = setup?.needed === true;
  const list = (
    <ItemList label={tChat.title}>
      {shown.map((x) => (
        <ItemRow
          key={x.id}
          title={x.title}
          meta={threadUsage(x)}
          lead={x.pinned ? <Icon name="pin" size={16} /> : undefined}
          end={
            <Badge tone="neutral">
              {engineOf(x) === 'local' ? t.chat.engineLocal : t.chat.engineRouter}
            </Badge>
          }
          onOpen={() => setParams({ t: x.id })}
        />
      ))}
    </ItemList>
  );
  const search = (
    <TextField
      label={tChat.search}
      labelHidden
      placeholder={tChat.search}
      type="search"
      value={query}
      onChange={(e) => setQuery(e.target.value)}
    />
  );

  return (
    <>
      <PageHeader title={tChat.title}>
        {setupRead && !needsSetup ? (
          // One filled action per page (C23): while the empty state offers "Neuer Chat", this steps back.
          <PageAction
            short={t.nav.plusThings.chat}
            plusName={tChat.newChat}
            variant={isEmpty ? 'secondary' : 'primary'}
            onClick={() => void create()}
          >
            <Icon name="plus" size={18} />
            {tChat.newChat}
          </PageAction>
        ) : null}
        {/* QA 7 (HD3): the rare view in the head's ⋯ beside the gear, not as a control above the list. */}
        <StartDataMenu
          moduleId="chat"
          items={[
            {
              id: 'archived',
              label: tChat.showArchived,
              checked: archived,
              onSelect: () => setArchived(!archived),
            },
            {
              id: 'training',
              label: tAi.training.open,
              onSelect: () => void navigate('/models/training'),
            },
          ]}
        />
      </PageHeader>
      {/* Models and playground in plain sight (not in „⋯“), under the head: the head holds only the action and „⋯“
          (Identity 4.0). The playground page explains itself where it cannot run. */}
      {setupRead ? (
        <div className={styles.tools} data-testid="chat-tools">
          <Button onClick={() => void navigate('/chat/models')} data-testid="chat-open-models">
            <Icon name="cpu" size={18} />
            {tChat.playground.headerModels}
          </Button>
          <Button
            onClick={() => void navigate('/chat/playground')}
            data-testid="chat-open-playground"
          >
            <Icon name="play" size={18} />
            {tChat.playground.headerPlayground}
          </Button>
        </div>
      ) : null}
      {setupRead && needsSetup ? (
        <>
          <SetupEmpty setup={setup} />
          {threads && threads.some((x) => x.archived === archived) ? (
            <div className={styles.layout} data-after-hint="">
              <h2 className={styles.groupLabel}>{tChat.chats}</h2>
              {/* Search only once there is something to tell apart. */}
              {threads.filter((x) => x.archived === archived).length >= 2 ? search : null}
              {list}
            </div>
          ) : null}
        </>
      ) : setupRead ? (
        <div className={styles.layout}>
          {search}
          {threads && shown.length === 0 ? (
            // No chat yet: one verb.
            <EmptyState
              title={tChat.empty}
              testId="chat-empty"
              motif={<SignatureMark id="bubble" size={64} />}
            >
              {isEmpty ? (
                <Button variant="primary" onClick={() => void create()}>
                  {tChat.newChat}
                </Button>
              ) : null}
            </EmptyState>
          ) : (
            list
          )}
        </div>
      ) : (
        <div aria-busy="true" data-testid="chat-reading" />
      )}
    </>
  );
}
