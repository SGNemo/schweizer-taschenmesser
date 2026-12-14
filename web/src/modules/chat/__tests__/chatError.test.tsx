// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tAi } from '@/strings.ai';
import { tChat } from '@/strings.chat';
import { ChatError, primaryAction, type ChatFailure } from '../components/ChatError';

afterEach(cleanup);

function renderCard(error: ChatFailure, extra: Partial<Parameters<typeof ChatError>[0]> = {}) {
  const props = {
    error,
    providerName: 'Claude Test',
    model: 'claude-opus-5-5',
    canRetry: true,
    onRetry: vi.fn(),
    onChoose: vi.fn(),
    onOpenAiSettings: vi.fn(),
    onOpenChatSettings: vi.fn(),
    ...extra,
  };
  render(<ChatError {...props} />);
  return { card: screen.getByTestId('chat-error'), props };
}

describe('chat error card', () => {
  it('picks the one place to fix it per error code', () => {
    expect(primaryAction('auth', false)).toBe('aiSettings');
    expect(primaryAction('billing', false)).toBe('aiSettings');
    expect(primaryAction('permission', false)).toBe('aiSettings');
    expect(primaryAction('not-configured', false)).toBe('aiSettings');
    expect(primaryAction('blocked', false)).toBe('choose');
    expect(primaryAction('model-not-found', false)).toBe('chatSettings');
    expect(primaryAction('bad-request', false)).toBe('chatSettings');
    expect(primaryAction('truncated', false)).toBe('chatSettings');
    expect(primaryAction('too-large', true)).toBe('newChat');
    expect(primaryAction('too-large', false)).toBe('retry');
    for (const code of ['rate-limit', 'overloaded', 'server', 'network', 'timeout', 'refusal'])
      expect(primaryAction(code, false)).toBe('retry');
    expect(primaryAction('provider-paused', false)).toBe('choose');
  });

  it('a rejected key: title, body, settings first, console link, folded details without content', async () => {
    const user = userEvent.setup();
    const { card, props } = renderCard(
      { code: 'auth', detail: 'invalid x-api-key', status: 401, requestId: 'req_7' },
      { consoleUrl: 'https://console.example/keys' },
    );
    expect(card).toHaveAttribute('role', 'alert');
    expect(card).toHaveAttribute('data-code', 'auth');
    expect(card).toHaveTextContent(tAi.failure.auth.title);
    expect(card).toHaveTextContent(tAi.failure.auth.body);
    const primary = within(card).getByRole('button', { name: tChat.errorCard.openAiSettings });
    expect(primary).toHaveAttribute('data-variant', 'primary');
    await user.click(primary);
    expect(props.onOpenAiSettings).toHaveBeenCalled();
    expect(within(card).getByTestId('chat-error-console')).toHaveAttribute(
      'href',
      'https://console.example/keys',
    );
    const details = within(card).getByTestId('chat-error-details');
    expect(details).toHaveTextContent('401');
    expect(details).toHaveTextContent('req_7');
    expect(details).toHaveTextContent('invalid x-api-key');
    expect(details).toHaveTextContent('claude-opus-5-5');
  });

  it('an unknown model names it and points to the chat settings', () => {
    const { card } = renderCard({ code: 'model-not-found', model: 'claude-nope', status: 404 });
    expect(card).toHaveTextContent('Das Modell „claude-nope“ gibt es bei diesem Anbieter nicht.');
    expect(
      within(card).getByRole('button', { name: tChat.errorCard.openChatSettings }),
    ).toHaveAttribute('data-variant', 'primary');
    expect(within(card).queryByTestId('chat-error-console')).toBeNull();
  });

  it('offers no retry where sending again cannot help', () => {
    for (const code of [
      'auth',
      'permission',
      'billing',
      'model-not-found',
      'not-configured',
    ] as const) {
      const { card } = renderCard({ code });
      expect(within(card).queryByTestId('chat-error-retry')).toBeNull();
      cleanup();
    }
    for (const code of ['rate-limit', 'overloaded', 'server', 'network', 'bad-request'] as const) {
      const { card } = renderCard({ code });
      expect(within(card).getByTestId('chat-error-retry')).toBeInTheDocument();
      cleanup();
    }
  });

  it('a rate limit says how long to wait and offers retry first', () => {
    const { card } = renderCard({ code: 'rate-limit', retryAfterMs: 30_000 });
    expect(card).toHaveTextContent('Versuche es in 30 Sekunden noch einmal.');
    expect(within(card).getByRole('button', { name: tChat.retry })).toHaveAttribute(
      'data-variant',
      'primary',
    );
  });

  it('tests the connection inline: model and time on success, the short title on failure', async () => {
    const user = userEvent.setup();
    const onTest = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        ms: 420,
        model: 'claude-opus-5-5',
        inputTokens: 9,
        outputTokens: 16,
      })
      .mockResolvedValueOnce({ ok: false, code: 'billing' });
    const { card } = renderCard({ code: 'server' }, { onTest });
    await user.click(within(card).getByRole('button', { name: tChat.errorCard.test }));
    expect(await within(card).findByTestId('chat-error-test')).toHaveTextContent(
      tChat.errorCard.testOk(420, 'claude-opus-5-5'),
    );
    await user.click(within(card).getByRole('button', { name: tChat.errorCard.test }));
    expect(await within(card).findByTestId('chat-error-test')).toHaveTextContent(
      tAi.failure.billing.title,
    );
  });

  it('local codes keep their one line: no test, no details', () => {
    const { card } = renderCard({ code: 'no-engine' }, { onTest: vi.fn() });
    expect(card).toHaveTextContent(tChat.errors['no-engine']!);
    expect(within(card).queryByTestId('chat-error-test-run')).toBeNull();
    expect(within(card).queryByTestId('chat-error-details')).toBeNull();
  });
});
