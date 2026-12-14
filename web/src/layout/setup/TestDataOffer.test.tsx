// @vitest-environment jsdom
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AutoFillOptions } from '@/core/seed/dev';
import { tDev } from '@/strings.dev';
import { useTestDataLoading } from './testDataLoading';

const autoFillIfEmpty = vi.fn(async (_db?: unknown, _opts?: AutoFillOptions) => true);
vi.mock('@/core/seed/load', () => ({ loadSeed: async () => ({ autoFillIfEmpty }) }));

const { default: TestDataOffer } = await import('./TestDataOffer');

beforeEach(() => autoFillIfEmpty.mockClear());

describe('A10 (round 5): the Dev-Preview asks before it fills an empty app', () => {
  it('fills only after "Mit Testdaten ansehen" and says what it does', async () => {
    render(<TestDataOffer />);
    expect(screen.getByText(tDev.offer.hint)).toBeInTheDocument();
    expect(autoFillIfEmpty).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole('button', { name: tDev.offer.button }));
    await waitFor(() =>
      expect(autoFillIfEmpty).toHaveBeenCalledWith(
        undefined,
        expect.objectContaining({ asked: true }),
      ),
    );
  });
});

describe('QA 8 R2: progress while the rows are written', () => {
  it('counts like the loader in Settings and holds the card until every module is filled', async () => {
    let opts: AutoFillOptions | undefined;
    let finish!: () => void;
    autoFillIfEmpty.mockImplementationOnce(async (_db, o) => {
      opts = o;
      await new Promise<void>((resolve) => (finish = resolve));
      return true;
    });
    const loading = renderHook(() => useTestDataLoading());
    render(<TestDataOffer />);
    await userEvent.setup().click(screen.getByRole('button', { name: tDev.offer.button }));
    await waitFor(() => expect(opts).toBeDefined());
    expect(loading.result.current).toBe(true);
    act(() => opts!.onProgress!(120, 900));
    expect(screen.getByTestId('welcome-testdata')).toHaveTextContent(tDev.load.busy(120, 900));
    // Every module filled: the card may go now, while the slow hooks still run.
    act(() => opts!.onRowsWritten!());
    expect(loading.result.current).toBe(false);
    await act(async () => finish());
    await waitFor(() =>
      expect(screen.getByTestId('welcome-testdata')).toHaveTextContent(tDev.offer.button),
    );
  });

  it('says so when loading fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    autoFillIfEmpty.mockRejectedValueOnce(new Error('boom'));
    render(<TestDataOffer />);
    await userEvent.setup().click(screen.getByRole('button', { name: tDev.offer.button }));
    expect(await screen.findByRole('alert')).toHaveTextContent(tDev.load.error);
  });
});
