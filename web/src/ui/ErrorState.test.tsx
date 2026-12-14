// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ErrorState } from './Misc';

describe('ErrorState (the shared error card)', () => {
  it('says what failed, what to do and offers a retry', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(
      <ErrorState
        title="Das Wetter ließ sich nicht laden."
        hint="Versuch es in ein paar Minuten erneut."
        onRetry={onRetry}
        testId="card"
      />,
    );
    const card = screen.getByTestId('card');
    expect(card).toHaveAttribute('role', 'status');
    expect(card).toHaveTextContent('Das Wetter ließ sich nicht laden.');
    expect(card).toHaveTextContent('Versuch es in ein paar Minuten erneut.');
    await user.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('has no button without onRetry and keeps an extra line', () => {
    render(
      <ErrorState title="Nicht erreichbar.">
        <a href="/settings">Zu den Einstellungen</a>
      </ErrorState>,
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByRole('link', { name: 'Zu den Einstellungen' })).toBeVisible();
  });

  it('carries its meaning in an icon and words, not in colour alone', () => {
    const { container } = render(<ErrorState title="Nicht erreichbar." hint="Später erneut." />);
    expect(container.querySelector('svg')).not.toBeNull();
    expect(container.querySelector('[aria-hidden="true"] svg')).not.toBeNull();
    expect(screen.getAllByRole('paragraph')).toHaveLength(2);
  });
});
