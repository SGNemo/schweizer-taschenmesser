import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useSearchParams } from 'react-router';
import { loadAiConfig, providerRef } from '@/core/ai/config';
import { findModelByFile } from '@/core/ai/local/catalogue';
import { chatModelOf } from '@/core/ai/local/own';
import { useLocalPrefs } from '@/core/ai/local/prefs';
import { useLocalModel } from '@/core/ai/local/state';
import { setEntryModel } from '@/core/ai/ollamaSetup';
import { setSettings } from '@/core/settings/settings';
import {
  ModelsHub,
  setDeviceDefault,
  type ModelChoice,
  type ModelsHubProps,
} from '@/pages/models/ModelsHub';
import { useUiStore } from '@/stores/ui';
import { tAi } from '@/strings.ai';
import { tChat } from '@/strings.chat';
import { ChatTabs } from '../components/ChatTabs';
import { threadRepo } from '../repo';
import type { Thread } from '../schema';
import { settings } from '../settings';

/** The chat's address: the list, or one chat (`?t=`). */
const chatPath = (threadId: string | undefined) =>
  threadId ? `/chat?t=${encodeURIComponent(threadId)}` : '/chat';

/** What is "Aktiv" for this chat: its built-in model, or the Ollama model it is pinned to. */
function activeOf(
  thread: Thread,
  status: Parameters<typeof chatModelOf>[1],
  deviceFile: string,
  ollamaEntry: (id: string) => { model: string; kind: string } | undefined,
): ModelsHubProps['activeChoice'] {
  if (thread.engine === 'local') {
    const own = thread.localModel ? chatModelOf(thread.localModel, status) : undefined;
    const installed = own && status?.models.some((x) => x.file === own.file);
    const model = installed ? own : findModelByFile(deviceFile);
    return { kind: 'builtin', id: model?.id ?? '' };
  }
  const entry = thread.providerId ? ollamaEntry(thread.providerId) : undefined;
  if (entry?.kind === 'ollama') return { kind: 'ollama', model: thread.model ?? entry.model };
  // A chat with another provider: none of the models here is the active one.
  return { kind: 'builtin', id: '' };
}

/**
 * Chat → models (`/chat/models`, `?thread=<id>` for one chat): the models page, where "use" applies to
 * that chat (or, without one, to new chats) and leads back to it.
 */
export default function ChatModels() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useUiStore((st) => st.toast);
  const prefs = useLocalPrefs();
  const status = useLocalModel((s) => s.status);
  const threadParam = params.get('thread') ?? undefined;
  // `null` = no such chat (or none asked for); `undefined` while reading.
  const thread = useLiveQuery(
    async () => (threadParam ? ((await threadRepo.get(threadParam)) ?? null) : null),
    [threadParam],
  );
  const config = useLiveQuery(() => loadAiConfig(), []);
  if (thread === undefined) return null;
  const threadId = thread?.id;
  const m = tAi.models;

  async function onUse(choice: ModelChoice) {
    const label = choice.kind === 'ollama' ? choice.model : choice.model.label;
    // A chat with a profile keeps its engine and base model: another model means a new chat.
    if (thread?.profileId) {
      toast(tChat.profile.modelsLocked);
      void navigate(chatPath(threadId));
      return;
    }
    if (threadId) {
      if (choice.kind !== 'ollama') {
        await threadRepo.update(threadId, { engine: 'local', localModel: choice.model.id });
      } else {
        const entry = (await loadAiConfig()).providers.find((p) => p.id === choice.entryId);
        if (!entry) return;
        // Pinned like „Anderen Anbieter wählen“ does, with the chosen model for this chat.
        await threadRepo.update(threadId, {
          engine: 'router',
          providerId: entry.id,
          providerLabel: entry.label || entry.id,
          providerRef: providerRef(entry),
          model: choice.model,
        });
      }
      toast(m.usedInChat(label));
    } else {
      // An own file never becomes the device default (that one also serves AI entry): the page
      // offers it only for one chat (`ownUse`).
      if (choice.kind === 'own') return;
      if (choice.kind === 'builtin') {
        // Without a chat the choice is meant for the device.
        setDeviceDefault(choice.model);
        await setSettings('module.chat', { defaultEngine: 'local' }, settings.defaults);
      } else {
        await setSettings('module.chat', { defaultEngine: 'router' }, settings.defaults);
        await setEntryModel(choice.entryId, choice.model);
      }
      toast(m.used(label));
    }
    void navigate(chatPath(threadId));
  }

  return (
    <ModelsHub
      // For one chat: back to it. Otherwise the page is one of the module's views.
      {...(threadId
        ? { back: { label: m.backToChat, to: chatPath(threadId) } }
        : { frame: { title: tChat.title, views: <ChatTabs value="models" /> } })}
      useLabel={threadId ? m.actions.useHere : undefined}
      activeChoice={
        thread
          ? activeOf(thread, status, prefs.file, (id) => config?.providers.find((p) => p.id === id))
          : undefined
      }
      onUse={onUse}
      ownUse={Boolean(threadId)}
    />
  );
}
