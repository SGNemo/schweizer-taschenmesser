import { tChat } from '@/strings.chat';
import { Icon } from '@/ui';
import styles from '../chat.module.css';
import type { Thread } from '../schema';
import { threadBalance } from '../tokens';
import { formatTokens, formatUsd } from './AnswerFigures';
import { engineOf } from '../profile';

/**
 * „Bilanz dieses Chats“ in the composer's foot: the provider's sums (regenerated answers included)
 * and the estimated cost, folded. Answers without figures are counted, never shown as 0 tokens.
 */
export function ChatBalance({
  thread,
}: {
  thread: Pick<
    Thread,
    | 'engine'
    | 'profileId'
    | 'tokensIn'
    | 'tokensOut'
    | 'tokensCached'
    | 'tokensCacheWrite'
    | 'costUsd'
    | 'unmeteredAnswers'
  >;
}) {
  const b = threadBalance(thread);
  const f = tChat.figures;
  const metered = b.input + b.output > 0;
  const unmetered = b.unmetered > 0 ? tChat.balance.unmetered(b.unmetered) : undefined;
  if (!metered) {
    return (
      <p className={styles.usage} data-testid="chat-balance" data-balance="none">
        {unmetered ?? tChat.balance.none}
      </p>
    );
  }
  const router = engineOf(thread) === 'router';
  // A cloud chat with 0 USD has no price on file (or a free provider): "unknown", never "0".
  const cost = b.costUsd > 0 ? f.cost(formatUsd(b.costUsd)) : undefined;
  const summary = f.summary(formatTokens(b.input), formatTokens(b.output));
  return (
    <details className={styles.figures} data-testid="chat-balance" data-balance="real">
      <summary>
        <span>
          {tChat.balance.title}: {summary}
          {cost ? ` · ${cost}` : ''}
        </span>
        <span className={styles.chevron} aria-hidden="true">
          <Icon name="chevronDown" size={16} />
        </span>
      </summary>
      <dl className={styles.figureList}>
        <dt>{f.input}</dt>
        <dd>{formatTokens(b.input)}</dd>
        {b.cacheRead > 0 ? (
          <>
            <dt className={styles.figureSub}>{f.cacheRead}</dt>
            <dd>{formatTokens(b.cacheRead)}</dd>
          </>
        ) : null}
        {b.cacheWrite > 0 ? (
          <>
            <dt className={styles.figureSub}>{f.cacheWrite}</dt>
            <dd>{formatTokens(b.cacheWrite)}</dd>
          </>
        ) : null}
        <dt>{f.output}</dt>
        <dd>{formatTokens(b.output)}</dd>
        {router ? (
          <>
            <dt>{f.costLabel}</dt>
            <dd>{cost ?? f.costUnknown}</dd>
          </>
        ) : null}
      </dl>
      {unmetered ? <p className={styles.figureNote}>{unmetered}</p> : null}
      {router ? <p className={styles.figureNote}>{tChat.balance.note}</p> : null}
    </details>
  );
}
