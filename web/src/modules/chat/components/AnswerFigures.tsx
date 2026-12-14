import { Fragment } from 'react';
import { numberFormat } from '@/core/i18n/format';
import { tChat } from '@/strings.chat';
import { Icon } from '@/ui';
import styles from '../chat.module.css';
import type { Message } from '../schema';
import { answerFigures, type InputSplit } from '../tokens';

export const formatTokens = (n: number): string =>
  numberFormat({ maximumFractionDigits: 0 }).format(n);

/** An estimated amount in USD: small sums with four places, larger ones with two. */
export const formatUsd = (usd: number): string =>
  numberFormat({ minimumFractionDigits: 2, maximumFractionDigits: usd < 1 ? 4 : 2 }).format(usd);

const SPLIT_ROWS: (keyof InputSplit)[] = ['history', 'attachments', 'system', 'question'];

/**
 * Tokens and cost of one answer, under its text: the provider's real sums (folded), the estimated
 * split of the input, or a quiet line when the provider sent no figures. Nothing for answers without
 * any figures; local answers show their tokens without a cost.
 */
export function AnswerFigures({ message }: { message: Message }) {
  const figures = answerFigures(message);
  const f = tChat.figures;
  if (figures.kind === 'none') return null;
  if (figures.kind === 'missing') {
    return (
      <p className={styles.usage} data-testid="msg-figures" data-figures="missing">
        <span data-testid="msg-meta">{f.missing}</span>
      </p>
    );
  }
  const local = message.stage === 'local';
  const cost = figures.costUsd !== undefined ? f.cost(formatUsd(figures.costUsd)) : undefined;
  const percent = numberFormat({ style: 'percent', maximumFractionDigits: 0 });
  const summary = f.summary(formatTokens(figures.input), formatTokens(figures.output));
  return (
    <details className={styles.figures} data-testid="msg-figures" data-figures="real">
      <summary>
        <span className="sr-only">{f.label}: </span>
        <span data-testid="msg-meta">
          {summary}
          {cost && !local ? ` · ${cost}` : ''}
        </span>
        <span className={styles.chevron} aria-hidden="true">
          <Icon name="chevronDown" size={16} />
        </span>
      </summary>
      <div className={styles.figureBody}>
        <dl className={styles.figureList}>
          <dt>{f.input}</dt>
          <dd>{formatTokens(figures.input)}</dd>
          {figures.cacheRead > 0 ? (
            <>
              <dt className={styles.figureSub}>{f.cacheRead}</dt>
              <dd>{formatTokens(figures.cacheRead)}</dd>
            </>
          ) : null}
          {figures.cacheWrite > 0 ? (
            <>
              <dt className={styles.figureSub}>{f.cacheWrite}</dt>
              <dd>{formatTokens(figures.cacheWrite)}</dd>
            </>
          ) : null}
          <dt>{f.output}</dt>
          <dd>{formatTokens(figures.output)}</dd>
          {local ? null : (
            <>
              <dt>{f.costLabel}</dt>
              <dd>{cost ?? f.costUnknown}</dd>
            </>
          )}
        </dl>
        {local ? null : <p className={styles.figureNote}>{f.fromProvider}</p>}
        {figures.split ? (
          <div className={styles.figureSplit}>
            <p className={styles.figureTitle}>{f.splitTitle}</p>
            <dl className={styles.figureList}>
              {SPLIT_ROWS.filter((key) => Math.round(figures.split![key]) > 0).map((key) => {
                const tokens = formatTokens(figures.split![key]);
                return (
                  <Fragment key={key}>
                    <dt>{f[key]}</dt>
                    <dd>
                      {figures.input > 0
                        ? f.splitValue(tokens, percent.format(figures.split![key] / figures.input))
                        : tokens}
                    </dd>
                  </Fragment>
                );
              })}
            </dl>
            <p className={styles.figureNote}>{f.splitNote}</p>
          </div>
        ) : null}
      </div>
    </details>
  );
}
