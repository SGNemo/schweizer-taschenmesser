// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useUiStore } from '@/stores/ui';
import { tAccounts } from '@/strings.accounts';
import { ToolsDialog } from '../components/ToolsDialog';
import type * as Vault from '../vault';

// The vault locked while the new password was being computed: nothing was saved.
vi.mock('../vault', async (importOriginal) => {
  const actual = await importOriginal<typeof Vault>();
  return {
    ...actual,
    changeMasterPassword: vi.fn(async () => Promise.reject(new actual.VaultError('locked'))),
  };
});

const tl = tAccounts.tools;
afterEach(() => vi.restoreAllMocks());

describe('changing the master password while the vault locks', () => {
  it('says the previous password still applies and closes the dialog', async () => {
    const user = userEvent.setup();
    const toast = vi.spyOn(useUiStore.getState(), 'toast');
    const onClose = vi.fn();
    render(<ToolsDialog open onClose={onClose} entries={[]} />);
    await user.type(await screen.findByLabelText(tl.oldPassword), 'Master-Passwort-Nr-1'); // gitleaks:allow
    await user.type(screen.getByLabelText(tl.newPassword), '1234567890');
    await user.click(await screen.findByRole('button', { name: tAccounts.setup.suggest }));
    const submit = screen.getByRole('button', { name: tl.changePassword });
    await waitFor(() => expect(submit).toBeEnabled());
    await user.click(submit);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(toast).toHaveBeenCalledWith(tl.passwordNotChanged);
    expect(toast).not.toHaveBeenCalledWith(tl.passwordChanged);
  });
});
