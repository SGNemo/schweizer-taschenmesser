// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useUiStore } from '@/stores/ui';
import { useActiveProfileId } from './useActiveProfile';

const read = vi.hoisted(() => ({ fn: vi.fn() }));
vi.mock('@/core/settings/values', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  readValues: read.fn,
}));

beforeEach(() => {
  read.fn.mockReset();
  read.fn.mockResolvedValue({});
  useUiStore.setState({ theme: 'light', toasts: [] });
});

describe('useActiveProfileId', () => {
  it('re-reads on a look change, not on a toast', async () => {
    renderHook(() => useActiveProfileId([]));
    await waitFor(() => expect(read.fn).toHaveBeenCalledTimes(1));

    act(() => {
      useUiStore.getState().toast('Hallo');
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(read.fn).toHaveBeenCalledTimes(1);

    act(() => {
      useUiStore.getState().setTheme('dark');
    });
    await waitFor(() => expect(read.fn).toHaveBeenCalledTimes(2));
  });
});
