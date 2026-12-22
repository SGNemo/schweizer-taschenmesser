// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { enableModule } from '@/core/modules/activation';
import { getFocusSettings } from '@/core/settings/focus';
import todos from '@/modules/todos/manifest';
import { NotificationSourcesSection } from './NotificationSourcesSection';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('notifications per module', () => {
  it('keeps both switches when they are clicked right after each other', async () => {
    await enableModule(todos);
    render(<NotificationSourcesSection />);
    await screen.findByTestId('notify-row-todos');
    const [bell, alert] = screen.getAllByRole('switch', { name: /^ToDos/ });
    act(() => {
      fireEvent.click(bell!);
      fireEvent.click(alert!);
    });
    await waitFor(async () =>
      expect((await getFocusSettings()).notifyChannels.todos).toEqual({
        center: false,
        alert: false,
      }),
    );
  });
});
