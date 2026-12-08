import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { isAiConfigured, useAiConfig } from '@/core/ai/config';
import { useLocalModel } from '@/core/ai/local/state';
import { settingsPath } from '@/core/settings/registry/paths';
import { Button, Card } from '@/ui';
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

/** Shown in the chat until a local model is downloaded or a provider is usable; then it is the page's one action. */
export function SetupHint({
  setup,
  threadId,
}: {
  setup: ReturnType<typeof useChatSetup>;
  /** The open chat: the models page then sets the model for this chat. */
  threadId?: string;
}) {
  const navigate = useNavigate();
  if (!setup?.needed) return null;
  const { canDownload } = setup;
  const c = tChat.setup;
  return (
    <Card>
      <div className={styles.usage} data-testid="chat-setup-hint">
        {/* QA 7 M12: a hint, not a page of its own: one line of title, one of text, a small button. */}
        <p className={styles.hintTitle}>{c.title}</p>
        <p>{canDownload ? c.bodyLocal : c.bodyProviders}</p>
        <Button
          variant="primary"
          size="sm"
          // A model can be downloaded here: the chat's models page; else the providers in the settings.
          onClick={() =>
            void navigate(
              canDownload
                ? threadId
                  ? `/chat/models?thread=${encodeURIComponent(threadId)}`
                  : '/chat/models'
                : settingsPath('ki', 'ai'),
            )
          }
        >
          {canDownload ? c.openLocal : c.openProviders}
        </Button>
      </div>
    </Card>
  );
}
