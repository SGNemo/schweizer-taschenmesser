import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { isAiConfigured, useAiConfig } from '@/core/ai/config';
import { useLocalModel } from '@/core/ai/local/state';
import { settingsPath } from '@/core/settings/registry/paths';
import { Button, EmptyState } from '@/ui';
import { SignatureMark } from '@/ui/identity';
import styles from '../chat.module.css';
import { tChat } from '@/strings.chat';

/**
 * Whether the chat still needs a model: `undefined` while the config or the local-model status is unknown (nothing
 * flashes up for someone who is set up), else true until a local model is downloaded or a provider is usable.
 */
export function useChatSetup(): { needed: boolean; canDownload: boolean } | undefined {
  const config = useAiConfig();
  const status = useLocalModel((s) => s.status);
  useEffect(() => {
    void useLocalModel.getState().refresh();
  }, []);
  if (!config || !status) return undefined;
  return {
    needed: !isAiConfigured(config) && status.models.length === 0,
    canDownload: !status.unavailable,
  };
}

/** Where „KI einrichten“ leads: the chat's models page while a model can be downloaded here, else the AI settings. */
function useSetupTarget(setup: ReturnType<typeof useChatSetup>, threadId?: string) {
  const navigate = useNavigate();
  return () =>
    void navigate(
      setup?.canDownload
        ? threadId
          ? `/chat/models?thread=${encodeURIComponent(threadId)}`
          : '/chat/models'
        : settingsPath('ki', 'ai'),
    );
}

/**
 * The chat list without an AI (QA 8 D3 §4, direction A): the page's empty state like every module's – the module's
 * motif, one sentence, one button in the normal size. It stands at the top of the content; chats that exist follow it.
 */
export function SetupEmpty({ setup }: { setup: ReturnType<typeof useChatSetup> }) {
  const open = useSetupTarget(setup);
  if (!setup?.needed) return null;
  return (
    <EmptyState
      title={tChat.setup.sentence}
      testId="chat-setup-hint"
      motif={<SignatureMark id="bubble" size={64} />}
    >
      <Button variant="primary" onClick={open}>
        {tChat.setup.action}
      </Button>
    </EmptyState>
  );
}

/** An open chat without an AI: the same sentence and button as one quiet line above it (no card). */
export function SetupHint({
  setup,
  threadId,
}: {
  setup: ReturnType<typeof useChatSetup>;
  /** The open chat: the models page then sets the model for this chat. */
  threadId?: string;
}) {
  const open = useSetupTarget(setup, threadId);
  if (!setup?.needed) return null;
  return (
    <div className={styles.setupNote} data-testid="chat-setup-hint">
      <p>{tChat.setup.sentence}</p>
      <Button variant="primary" onClick={open}>
        {tChat.setup.action}
      </Button>
    </div>
  );
}
