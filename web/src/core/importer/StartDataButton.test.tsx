// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as RegistryModule from '@/core/setup/registry';
import { useSetupHost } from '@/core/setup/host';
import { db } from '@/core/db/db';
import { ensureInbox, taskRepo } from '@/modules/todos/repo';
import { taskSchema } from '@/modules/todos/schema';
import { t } from '@/strings';
import { tOnboarding } from '@/strings.onboarding';
import { StartDataButton } from './StartDataButton';

const stepFor = vi.hoisted(() => vi.fn<(id: string, start: boolean) => string | undefined>());
vi.mock('@/core/setup/registry', async (importOriginal) => ({
  ...(await importOriginal<typeof RegistryModule>()),
  setupStepIdForModule: stepFor,
}));

afterEach(() => {
  stepFor.mockReset();
  useSetupHost.getState().close();
});

describe('StartDataButton setup link', () => {
  it('shows the link only when the assistant has a step, and opens that step on click', async () => {
    stepFor.mockReturnValue('core.startdata');
    render(<StartDataButton moduleId="todos" />);
    await userEvent.click(screen.getByRole('button', { name: t.setup.open }));
    expect(useSetupHost.getState()).toMatchObject({ open: true, stepId: 'core.startdata' });
  });

  it('shows no link without a step, and nothing opens by itself', () => {
    stepFor.mockReturnValue(undefined);
    render(<StartDataButton moduleId="todos" />);
    expect(screen.getByRole('button', { name: tOnboarding.button })).toBeTruthy();
    expect(screen.queryByRole('button', { name: t.setup.open })).toBeNull();
    expect(useSetupHost.getState().open).toBe(false);
  });

  it('can leave the link out where the button already sits in the assistant', () => {
    stepFor.mockReturnValue('core.startdata');
    render(<StartDataButton moduleId="todos" setupLink={false} />);
    expect(screen.queryByRole('button', { name: t.setup.open })).toBeNull();
  });

  it('renders nothing for a module without start data', () => {
    stepFor.mockReturnValue('core.startdata');
    const { container } = render(<StartDataButton moduleId="nope" />);
    expect(container.textContent).toBe('');
  });
});

describe('StartDataButton once the module holds entries', () => {
  it('is one small quiet button without the assistant link', async () => {
    stepFor.mockReturnValue('core.startdata');
    await db.table('todos_task').clear();
    await taskRepo.create(taskSchema.parse({ listId: 'inbox', title: 'Vorhanden' }));
    render(<StartDataButton moduleId="todos" />);
    const button = await screen.findByRole('button', { name: tOnboarding.button });
    await vi.waitFor(() => expect(screen.queryByRole('button', { name: t.setup.open })).toBeNull());
    expect(button.className).toMatch(/ghost/);
    expect(button.className).toMatch(/sm/);
    await db.table('todos_task').clear();
  });

  it('stays the full button next to the assistant link while only the self-made inbox list exists', async () => {
    stepFor.mockReturnValue('core.startdata');
    await db.table('todos_task').clear();
    await db.table('todos_list').clear();
    await ensureInbox('Eingang');
    render(<StartDataButton moduleId="todos" />);
    await screen.findByRole('button', { name: tOnboarding.button });
    // Give the live "has entries" query time to settle: the link must still be there afterwards.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 300));
    });
    expect(screen.getByRole('button', { name: t.setup.open })).toBeTruthy();
    await db.table('todos_list').clear();
  });
});
