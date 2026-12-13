// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const service = vi.hoisted(() => ({
  encryptionRenewable: vi.fn(async () => true),
  renewEncryption: vi.fn(async (): Promise<string> => 'ok'),
}));
vi.mock('@/core/sync/service', () => service);

import { tSync } from '@/strings.sync';
import { SyncRenewEncryption } from './SyncRenewEncryption';

beforeEach(() => {
  service.encryptionRenewable.mockResolvedValue(true);
  service.renewEncryption.mockReset();
});

const open = async () => {
  render(<SyncRenewEncryption />);
  fireEvent.click(await screen.findByRole('button', { name: tSync.renew }));
};

describe('SyncRenewEncryption', () => {
  it('stays hidden where the server cannot be renewed', async () => {
    service.encryptionRenewable.mockResolvedValue(false);
    const { container } = render(<SyncRenewEncryption />);
    await waitFor(() => expect(service.encryptionRenewable).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('asks for the server token, renews and hides itself', async () => {
    service.renewEncryption.mockResolvedValue('ok');
    await open();
    const confirm = screen.getByRole('button', { name: tSync.renewConfirm });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText(tSync.renewToken), {
      target: { value: 'shared-token-123' },
    });
    fireEvent.click(confirm);
    await waitFor(() => expect(screen.queryByTestId('sync-renew')).toBeNull());
    expect(service.renewEncryption).toHaveBeenCalledWith('shared-token-123');
  });

  it('says why it did not work and keeps the dialog open', async () => {
    service.renewEncryption.mockResolvedValue('wrong-token');
    await open();
    fireEvent.change(screen.getByLabelText(tSync.renewToken), { target: { value: 'device' } });
    fireEvent.click(screen.getByRole('button', { name: tSync.renewConfirm }));
    expect(await screen.findByRole('alert')).toHaveTextContent(tSync.renewFailed['wrong-token']!);
    expect(screen.getByRole('button', { name: tSync.renewConfirm })).toBeInTheDocument();
  });
});
