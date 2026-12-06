// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { tChat } from '@/strings.chat';
import { AnswerFigures } from '../components/AnswerFigures';
import { ChatBalance } from '../components/ChatBalance';
import type { Message } from '../schema';

afterEach(cleanup);

const answer = (extra: Partial<Message> = {}): Message =>
  ({ threadId: 't', role: 'assistant', content: 'Antwort', stage: 'cloud', ...extra }) as Message;

describe('AnswerFigures', () => {
  it('shows real figures with an estimated cost, cache rows and the estimated split', () => {
    render(
      <AnswerFigures
        message={answer({
          tokensIn: 1000,
          tokensOut: 50,
          tokensCached: 800,
          tokensCacheWrite: 100,
          costUsd: 0.0123,
          inputChars: { history: 600, attachments: 0, system: 100, question: 300 },
        })}
      />,
    );
    const box = screen.getByTestId('msg-figures');
    expect(box).toHaveAttribute('data-figures', 'real');
    const meta = screen.getByTestId('msg-meta');
    expect(meta).toHaveTextContent('1.000 → 50 Token');
    expect(meta).toHaveTextContent('ca. 0,0123 $');
    expect(box).toHaveTextContent(tChat.figures.cacheRead);
    expect(box).toHaveTextContent(tChat.figures.cacheWrite);
    expect(box).toHaveTextContent(tChat.figures.fromProvider);
    expect(box).toHaveTextContent(tChat.figures.splitTitle);
    expect(box).toHaveTextContent(tChat.figures.splitNote);
    expect(within(box).getByText(tChat.figures.history)).toBeInTheDocument();
    // Rounded tokens and their share; a part with no tokens (no attachments) gets no row.
    expect(box).toHaveTextContent(tChat.figures.splitValue('600', '60 %'));
    expect(within(box).queryByText(tChat.figures.attachments)).toBeNull();
  });

  it('shows no split and no cache rows when the answer has neither', () => {
    render(<AnswerFigures message={answer({ tokensIn: 40, tokensOut: 10, costUsd: 0.001 })} />);
    const box = screen.getByTestId('msg-figures');
    expect(box).not.toHaveTextContent(tChat.figures.splitTitle);
    expect(box).not.toHaveTextContent(tChat.figures.cacheRead);
    expect(box).not.toHaveTextContent(tChat.figures.cacheWrite);
  });

  it('says the cost is unknown when there is no price, never 0', () => {
    render(<AnswerFigures message={answer({ tokensIn: 40, tokensOut: 10 })} />);
    expect(screen.getByTestId('msg-figures')).toHaveTextContent(tChat.figures.costUnknown);
    expect(screen.getByTestId('msg-meta')).not.toHaveTextContent('ca.');
  });

  it('local answers show tokens without a cost', () => {
    render(
      <AnswerFigures
        message={answer({ stage: 'local', tokensIn: 40, tokensOut: 10, costUsd: 0.5 })}
      />,
    );
    expect(screen.getByTestId('msg-meta')).not.toHaveTextContent('ca.');
    expect(screen.getByTestId('msg-figures')).not.toHaveTextContent(tChat.figures.fromProvider);
  });

  it('renders the quiet missing line for usageMissing, never "0 Token"', () => {
    const { container } = render(<AnswerFigures message={answer({ usageMissing: true })} />);
    const box = screen.getByTestId('msg-figures');
    expect(box).toHaveAttribute('data-figures', 'missing');
    expect(screen.getByTestId('msg-meta')).toHaveTextContent(tChat.figures.missing);
    expect(container).not.toHaveTextContent('0 Token');
    expect(container).not.toHaveTextContent('→');
  });

  it('renders nothing for a message without figures', () => {
    const { container } = render(<AnswerFigures message={answer()} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('ChatBalance', () => {
  const thread = (extra = {}) => ({
    engine: 'router' as const,
    tokensIn: 0,
    tokensOut: 0,
    costUsd: 0,
    ...extra,
  });

  it('none: no figures yet', () => {
    render(<ChatBalance thread={thread()} />);
    const el = screen.getByTestId('chat-balance');
    expect(el).toHaveAttribute('data-balance', 'none');
    expect(el).toHaveTextContent(tChat.balance.none);
    expect(el).not.toHaveTextContent('0 Token');
  });

  it('real: sums, cache rows and estimated cost', () => {
    render(
      <ChatBalance
        thread={thread({
          tokensIn: 2000,
          tokensOut: 150,
          tokensCached: 1500,
          tokensCacheWrite: 200,
          costUsd: 0.05,
        })}
      />,
    );
    const el = screen.getByTestId('chat-balance');
    expect(el).toHaveAttribute('data-balance', 'real');
    expect(el).toHaveTextContent('2.000 → 150 Token');
    expect(el).toHaveTextContent('ca. 0,05 $');
    expect(el).toHaveTextContent(tChat.figures.cacheRead);
    expect(el).toHaveTextContent(tChat.figures.cacheWrite);
    expect(el).toHaveTextContent(tChat.balance.note);
  });

  it('only unmetered answers: counted, with no token sums', () => {
    render(<ChatBalance thread={thread({ unmeteredAnswers: 2 })} />);
    const el = screen.getByTestId('chat-balance');
    expect(el).toHaveAttribute('data-balance', 'none');
    expect(el).toHaveTextContent(tChat.balance.unmetered(2));
    expect(el).not.toHaveTextContent('Token');
  });

  it('real plus unmetered: sums and the count of answers without figures', () => {
    render(<ChatBalance thread={thread({ tokensIn: 10, tokensOut: 5, unmeteredAnswers: 1 })} />);
    const el = screen.getByTestId('chat-balance');
    expect(el).toHaveAttribute('data-balance', 'real');
    expect(el).toHaveTextContent(tChat.balance.unmetered(1));
  });
});
