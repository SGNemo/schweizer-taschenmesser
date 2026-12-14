import { useState } from 'react';
import { failureText } from '@/core/ai/failureText';
import type { ConnectionTest } from '@/core/ai/testConnection';
import { tChat } from '@/strings.chat';
import { Button, Icon } from '@/ui';
import type { ChatErrorCode } from '../engine';
import styles from '../chat.module.css';

export interface ChatFailure {
  code: ChatErrorCode;
  detail?: string;
  status?: number;
  requestId?: string;
  retryAfterMs?: number;
  model?: string;
}

/** Codes that never reached a provider: the old one-line text, no test, no details. */
const LOCAL_CODES: readonly string[] = [
  'ai-off',
  'no-engine',
  'local-unavailable',
  'no-thread',
  'aborted',
  'limit-reached',
  // A chat with a profile: the built-in model only, no provider was asked.
  'profile-no-runtime',
  'profile-missing',
  'profile-model-missing',
  'profile-params',
];
/** The fix is in Settings → KI (key, credit, model access, setup). */
const AI_SETTINGS_CODES: readonly string[] = ['auth', 'billing', 'permission', 'not-configured'];
/** The fix is in this chat's settings (model, options, length). */
const CHAT_SETTINGS_CODES: readonly string[] = ['model-not-found', 'bad-request', 'truncated'];
/** Sending the same request again cannot help: the key, credit, access, model or setup must change first. */
const NO_RETRY_CODES: readonly string[] = [
  'profile-no-runtime',
  'profile-missing',
  'profile-params',
  'auth',
  'permission',
  'billing',
  'model-not-found',
  'not-configured',
  // the user said no to the native question; it is asked again only at the next start
  'blocked',
];
/** The provider's console helps (key, credit, model access). */
const CONSOLE_CODES: readonly string[] = ['auth', 'billing', 'permission'];

type Primary = 'aiSettings' | 'chatSettings' | 'newChat' | 'retry' | 'choose';

export function primaryAction(code: string, hasNewChat: boolean): Primary {
  if (code === 'provider-paused' || code === 'blocked') return 'choose';
  if (AI_SETTINGS_CODES.includes(code)) return 'aiSettings';
  if (CHAT_SETTINGS_CODES.includes(code)) return 'chatSettings';
  if (code === 'too-large' && hasNewChat) return 'newChat';
  return 'retry';
}

/**
 * The calm card under a failed answer: what happened, why, and where to fix it (one primary action),
 * plus "Erneut versuchen" (only where sending again can help), "Verbindung testen" and folded technical details. Never shows the key or
 * any message text – only provider, model, HTTP status, request id and the provider's own message.
 */
export function ChatError({
  error,
  providerName,
  model,
  ollamaHost,
  consoleUrl,
  paused,
  canRetry,
  choose,
  onRetry,
  onChoose,
  onOpenAiSettings,
  onOpenChatSettings,
  onNewChat,
  onOpenModels,
  onTest,
}: {
  error: ChatFailure;
  providerName?: string;
  /** The model the chat asks for (entry or chat setting), if the error does not name one. */
  model?: string;
  /** The chat's provider is Ollama at this address: "not reachable" names it and says to start Ollama. */
  ollamaHost?: string;
  /** Where the provider's console is (preset `keyUrl`). */
  consoleUrl?: string;
  /** `provider-paused`: why (`paused`, `limit`, `not-set-up`). */
  paused?: string;
  canRetry: boolean;
  /** Label of "Anderen Anbieter wählen" / "Anbieter wählen"; absent = not offered. */
  choose?: string;
  onRetry: () => void;
  onChoose: () => void;
  onOpenAiSettings: () => void;
  onOpenChatSettings?: () => void;
  onNewChat?: () => void;
  /** The models page of this chat (a profile's base model is missing here). */
  onOpenModels?: () => void;
  /** Tests the chat's provider with the chat's model and options; absent = not offered. */
  onTest?: () => Promise<ConnectionTest>;
}) {
  const [test, setTest] = useState<ConnectionTest | 'running'>();
  // A new error drops the result of a test made for the previous one (adjusting state while rendering).
  const [testedFor, setTestedFor] = useState(error);
  if (testedFor !== error) {
    setTestedFor(error);
    setTest(undefined);
  }

  const { code } = error;
  const askedModel = error.model ?? model;
  const local = LOCAL_CODES.includes(code);
  const isPaused = code === 'provider-paused';

  let title: string;
  let body: string | undefined;
  if (isPaused) {
    title =
      paused === 'not-set-up'
        ? tChat.provider.missing(providerName)
        : paused === 'limit'
          ? tChat.provider.limit(providerName)
          : tChat.provider.paused(providerName);
  } else if (code === 'profile-model-missing' && askedModel) {
    title = tChat.profile.modelMissing(askedModel);
  } else if (local) {
    title = tChat.errors[code] ?? tChat.errors.fallback!;
  } else {
    const text = failureText(code, {
      model: askedModel,
      retryAfterMs: error.retryAfterMs,
      ...(providerName ? { provider: providerName } : {}),
      ...(ollamaHost ? { ollamaHost } : {}),
    });
    title = text.title;
    body = text.body;
  }

  const primary = local ? undefined : primaryAction(code, !!onNewChat);
  const showTest = !!onTest && !local && !(isPaused && paused !== 'paused');
  const showConsole = !!consoleUrl && CONSOLE_CODES.includes(code);
  const showRetry =
    canRetry && code !== 'aborted' && code !== 'no-thread' && !NO_RETRY_CODES.includes(code);

  async function runTest() {
    if (!onTest) return;
    setTest('running');
    setTest(await onTest());
  }

  const retry = (
    <Button
      key="retry"
      variant={primary === 'retry' ? 'primary' : undefined}
      onClick={onRetry}
      data-testid="chat-error-retry"
    >
      {tChat.retry}
    </Button>
  );
  const chooseButton = choose ? (
    <Button
      key="choose"
      variant={primary === 'choose' ? 'primary' : undefined}
      onClick={onChoose}
      data-testid="chat-choose-provider"
    >
      {choose}
    </Button>
  ) : null;

  return (
    <div className={styles.errorCard} role="alert" data-testid="chat-error" data-code={code}>
      <p className={styles.errorTitle}>
        <Icon name="alert" size={18} />
        <span>{title}</span>
      </p>
      {body ? <p className={styles.errorBody}>{body}</p> : null}
      <div className={styles.errorActions}>
        {primary === 'aiSettings' ? (
          <Button variant="primary" onClick={onOpenAiSettings} data-testid="chat-error-ai-settings">
            {tChat.errorCard.openAiSettings}
          </Button>
        ) : null}
        {primary === 'chatSettings' && onOpenChatSettings ? (
          <Button
            variant="primary"
            onClick={onOpenChatSettings}
            data-testid="chat-error-chat-settings"
          >
            {tChat.errorCard.openChatSettings}
          </Button>
        ) : null}
        {primary === 'newChat' && onNewChat ? (
          <Button variant="primary" onClick={onNewChat} data-testid="chat-error-new-chat">
            {tChat.newChat}
          </Button>
        ) : null}
        {code === 'profile-model-missing' && onOpenModels ? (
          <Button variant="primary" onClick={onOpenModels} data-testid="chat-error-models">
            {tChat.profile.openModels}
          </Button>
        ) : null}
        {primary === 'choose' ? chooseButton : null}
        {showRetry ? retry : null}
        {primary !== 'choose' ? chooseButton : null}
        {showTest ? (
          <Button
            onClick={() => void runTest()}
            disabled={test === 'running'}
            data-testid="chat-error-test-run"
          >
            {test === 'running' ? tChat.errorCard.testing : tChat.errorCard.test}
          </Button>
        ) : null}
        {showConsole ? (
          <a
            className={styles.errorLink}
            href={consoleUrl}
            target="_blank"
            rel="noreferrer noopener"
            data-testid="chat-error-console"
          >
            {tChat.errorCard.console}
            <Icon name="external" size={16} />
          </a>
        ) : null}
      </div>
      {test && test !== 'running' ? (
        <p className={styles.errorBody} role="status" data-testid="chat-error-test">
          {test.ok
            ? tChat.errorCard.testOk(test.ms, test.model)
            : failureText(test.code, { model: askedModel }).title}
        </p>
      ) : null}
      {!local && !isPaused ? (
        <details className={styles.errorDetails} data-testid="chat-error-details">
          <summary>{tChat.errorCard.details}</summary>
          <dl className={styles.errorFacts}>
            {providerName ? (
              <>
                <dt>{tChat.errorCard.provider}</dt>
                <dd>{providerName}</dd>
              </>
            ) : null}
            {askedModel ? (
              <>
                <dt>{tChat.errorCard.model}</dt>
                <dd>{askedModel}</dd>
              </>
            ) : null}
            {error.status !== undefined ? (
              <>
                <dt>{tChat.errorCard.status}</dt>
                <dd>{error.status}</dd>
              </>
            ) : null}
            {error.requestId ? (
              <>
                <dt>{tChat.errorCard.requestId}</dt>
                <dd>{error.requestId}</dd>
              </>
            ) : null}
            {error.detail && error.detail !== code ? (
              <>
                <dt>{tChat.errorCard.message}</dt>
                <dd>{error.detail}</dd>
              </>
            ) : null}
          </dl>
        </details>
      ) : null}
    </div>
  );
}
