// @vitest-environment jsdom
/** The pantry page: − / + count every tap, a scanned code counts once, the camera never stays on. */
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { ScanDialog } from '../components/ScanDialog';
import { itemRepo } from '../repo';
import PantryPage from '../routes/PantryPage';

const EAN = '4006381333931';

beforeEach(async () => {
  for (const t of ['pantry_item', '_modules', '_settings']) await db.table(t).clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const draw = () =>
  render(
    <MemoryRouter initialEntries={['/pantry']}>
      <PantryPage />
    </MemoryRouter>,
  );

const countOf = async (id: string) => (await itemRepo.get(id))?.count;

describe('PantryPage', () => {
  it('two quick taps on − and one on + all count', async () => {
    const item = await itemRepo.create({ name: 'Eier', place: 'fridge', count: 6 });
    draw();
    const less = await screen.findByRole('button', { name: 'Eier: einer weniger' });
    const more = screen.getByRole('button', { name: 'Eier: einer mehr' });
    // No await between the clicks: the second tap still sees the old count on screen.
    act(() => {
      less.click();
      less.click();
      more.click();
    });
    await waitFor(async () => expect(await countOf(item.id)).toBe(5));
  });

  it('a typed code of a known item adds one, also when „Übernehmen“ is pressed twice', async () => {
    const item = await itemRepo.create({ name: 'Bohnen', place: 'pantry', count: 1, ean: EAN });
    const user = userEvent.setup();
    draw();
    await screen.findByText('Bohnen');
    await user.click(screen.getByRole('button', { name: /Mehr|⋯|Weitere/ }));
    await user.click(await screen.findByRole('menuitem', { name: /Scannen|Barcode/ }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), EAN);
    const use = within(dialog).getByRole('button', { name: 'Übernehmen' });
    act(() => {
      use.click();
      use.click();
    });
    await waitFor(async () => expect(await countOf(item.id)).toBe(2));
    await new Promise((r) => setTimeout(r, 50));
    expect(await countOf(item.id)).toBe(2);
  });
});

describe('ScanDialog camera', () => {
  const camera = () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const stop = vi.fn();
    let answer: (s: MediaStream) => void = () => undefined;
    const stream = { getTracks: () => [{ stop }] } as unknown as MediaStream;
    vi.stubGlobal('navigator', {
      ...navigator,
      mediaDevices: {
        getUserMedia: () => new Promise<MediaStream>((r) => (answer = r)),
      },
    });
    return { stop, grant: () => answer(stream) };
  };

  it('stops a camera that only answers after the dialog closed', async () => {
    vi.stubGlobal(
      'BarcodeDetector',
      class {
        detect = () => Promise.resolve([]);
      },
    );
    const { stop, grant } = camera();
    const { rerender } = render(
      <ScanDialog open onClose={() => undefined} onCode={() => undefined} />,
    );
    await userEvent.click(screen.getByRole('button', { name: /Kamera/ }));
    rerender(<ScanDialog open={false} onClose={() => undefined} onCode={() => undefined} />);
    await act(async () => grant());
    expect(stop).toHaveBeenCalled();
  });

  it('reports a code once although several detections answer together', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      vi.stubGlobal(
        'BarcodeDetector',
        class {
          // Slow answers: several overlapping calls would all find the code.
          detect = () => new Promise((r) => setTimeout(() => r([{ rawValue: EAN }]), 600));
        },
      );
      const { stop, grant } = camera();
      const onCode = vi.fn();
      render(<ScanDialog open onClose={() => undefined} onCode={onCode} />);
      await userEvent.click(screen.getByRole('button', { name: /Kamera/ }));
      await act(async () => grant());
      const video = document.querySelector('video')!;
      Object.defineProperty(video, 'readyState', { value: 4 });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
      });
      expect(onCode).toHaveBeenCalledTimes(1);
      expect(onCode).toHaveBeenCalledWith(EAN);
      expect(stop).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
