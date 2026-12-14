// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const capture = vi.hoisted(() => ({
  captureFrame: vi.fn(),
  copyImage: vi.fn(),
  shareImage: vi.fn(),
  canShareImage: vi.fn(() => false),
  countDown: vi.fn(),
}));
vi.mock('./capture', () => capture);
const saveFile = vi.hoisted(() => vi.fn(async () => 'saved'));
const platform = vi.hoisted(() => ({ snip: undefined as { capture: unknown } | undefined }));
vi.mock('@/core/platform', () => ({
  getPlatform: () => ({ saveFile, snip: platform.snip }),
}));

import { useUiStore } from '@/stores/ui';
import ScreenshotTool from './View';

const shot = { blob: new Blob(['png'], { type: 'image/png' }), width: 640, height: 400 };

beforeEach(() => {
  Object.defineProperty(navigator, 'mediaDevices', {
    value: { getDisplayMedia: vi.fn() },
    configurable: true,
  });
  URL.createObjectURL = vi.fn(() => 'blob:shot');
  URL.revokeObjectURL = vi.fn();
  platform.snip = undefined;
  capture.countDown.mockReset();
  capture.countDown.mockResolvedValue(undefined);
  capture.captureFrame.mockReset();
  capture.copyImage.mockReset();
  saveFile.mockClear();
});
afterEach(cleanup);

describe('ScreenshotTool', () => {
  it('says so, friendly, where the device cannot capture', () => {
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true });
    render(<ScreenshotTool />);
    expect(screen.getByTestId('screenshot-unsupported')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Bildschirm aufnehmen' })).toBeNull();
  });

  it('takes a picture, shows it and saves it as a PNG with the time in the name', async () => {
    capture.captureFrame.mockResolvedValue(shot);
    render(<ScreenshotTool />);
    fireEvent.click(screen.getByRole('button', { name: 'Bildschirm aufnehmen' }));
    const img = await screen.findByTestId('screenshot-preview');
    expect(img).toHaveAttribute('alt', expect.stringContaining('640 × 400'));
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(saveFile).toHaveBeenCalled());
    expect(saveFile).toHaveBeenCalledWith(
      expect.objectContaining({
        mime: 'image/png',
        fileName: expect.stringMatching(/^bildschirmfoto-.*\.png$/),
      }),
    );
  });

  it('a dismissed picker is "Nichts aufgenommen.", a real failure asks to try again', async () => {
    capture.captureFrame.mockRejectedValueOnce({ name: 'NotAllowedError' });
    render(<ScreenshotTool />);
    fireEvent.click(screen.getByRole('button', { name: 'Bildschirm aufnehmen' }));
    expect(await screen.findByText('Nichts aufgenommen.')).toBeInTheDocument();
    capture.captureFrame.mockRejectedValueOnce(new Error('no-frame'));
    fireEvent.click(screen.getByRole('button', { name: 'Bildschirm aufnehmen' }));
    expect(
      await screen.findByText('Die Aufnahme hat nicht geklappt. Probier es noch einmal.'),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('screenshot-preview')).toBeNull();
  });

  it('discarding removes the picture', async () => {
    capture.captureFrame.mockResolvedValue(shot);
    render(<ScreenshotTool />);
    fireEvent.click(screen.getByRole('button', { name: 'Bildschirm aufnehmen' }));
    await screen.findByTestId('screenshot-preview');
    fireEvent.click(screen.getByRole('button', { name: 'Verwerfen' }));
    expect(screen.queryByTestId('screenshot-preview')).toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalled();
  });

  it('asks for the 3 second pause only when ticked, and offers Teilen only where it exists', async () => {
    capture.captureFrame.mockResolvedValue(shot);
    render(<ScreenshotTool />);
    fireEvent.click(screen.getByRole('button', { name: 'Bildschirm aufnehmen' }));
    await screen.findByTestId('screenshot-preview');
    expect(capture.captureFrame).toHaveBeenLastCalledWith(
      expect.objectContaining({ delaySeconds: 0 }),
    );
    expect(screen.queryByRole('button', { name: 'Teilen' })).toBeNull();

    capture.canShareImage.mockReturnValue(true);
    fireEvent.click(screen.getByLabelText('Nach 3 Sekunden aufnehmen'));
    fireEvent.click(screen.getByRole('button', { name: 'Noch einmal aufnehmen' }));
    await waitFor(() =>
      expect(capture.captureFrame).toHaveBeenLastCalledWith(
        expect.objectContaining({ delaySeconds: 3 }),
      ),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Teilen' }));
    await waitFor(() => expect(capture.shareImage).toHaveBeenCalled());
  });

  it('closing the sheet during the pause ends the capture and keeps no picture', async () => {
    let opts: { cancelled: () => boolean } | undefined;
    capture.captureFrame.mockImplementation(async (o: { cancelled: () => boolean }) => {
      opts = o;
      await new Promise((r) => setTimeout(r, 150)); // a frame still arrives after the sheet closed
      return shot;
    });
    const { unmount } = render(<ScreenshotTool />);
    fireEvent.click(screen.getByRole('button', { name: 'Bildschirm aufnehmen' }));
    await waitFor(() => expect(opts).toBeDefined());
    expect(opts!.cancelled()).toBe(false);
    unmount();
    expect(opts!.cancelled()).toBe(true);
    await new Promise((r) => setTimeout(r, 200));
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it('copies through the clipboard helper', async () => {
    capture.captureFrame.mockResolvedValue(shot);
    capture.copyImage.mockResolvedValue(true);
    render(<ScreenshotTool />);
    fireEvent.click(screen.getByRole('button', { name: 'Bildschirm aufnehmen' }));
    await screen.findByTestId('screenshot-preview');
    fireEvent.click(screen.getByRole('button', { name: 'Kopieren' }));
    await waitFor(() => expect(capture.copyImage).toHaveBeenCalledWith(shot.blob));
  });

  describe('native snip (Windows app)', () => {
    const timings = { captureMs: 12, shownMs: 40 };
    const done = {
      status: 'done',
      png: Uint8Array.from([1, 2, 3]),
      width: 800,
      height: 600,
      copied: true,
      timings,
    };
    const snipCapture = vi.fn();
    const toasts = () => useUiStore.getState().toasts.map((x) => x.message);

    beforeEach(() => {
      snipCapture.mockReset();
      platform.snip = { capture: snipCapture };
      useUiStore.setState({ toasts: [] });
    });

    it('offers the snip button and hint instead of the browser capture', () => {
      render(<ScreenshotTool />);
      expect(screen.getByTestId('screenshot-take')).toHaveTextContent('Ausschnitt aufnehmen');
      expect(screen.queryByRole('button', { name: 'Bildschirm aufnehmen' })).toBeNull();
    });

    it('shows the picture with its latency and says it is on the clipboard', async () => {
      snipCapture.mockResolvedValue(done);
      render(<ScreenshotTool />);
      fireEvent.click(screen.getByTestId('screenshot-take'));
      const img = await screen.findByTestId('screenshot-preview');
      expect(img).toHaveAttribute('alt', expect.stringContaining('800 × 600'));
      expect(img).toHaveAttribute('data-capture-ms', '12');
      expect(img).toHaveAttribute('data-shown-ms', '40');
      expect(toasts()).toContain('Aufgenommen und in die Zwischenablage kopiert.');
      expect(capture.captureFrame).not.toHaveBeenCalled();
      expect(screen.getByTestId('screenshot-take')).toHaveTextContent('Neuer Ausschnitt');
    });

    it('says so when the clipboard did not take it', async () => {
      snipCapture.mockResolvedValue({ ...done, copied: false });
      render(<ScreenshotTool />);
      fireEvent.click(screen.getByTestId('screenshot-take'));
      await screen.findByTestId('screenshot-preview');
      expect(toasts()).toContain(
        'Aufgenommen. In die Zwischenablage ging es nicht, nutze „Kopieren“.',
      );
      expect(toasts()).not.toContain('Aufgenommen und in die Zwischenablage kopiert.');
    });

    it('cancelled: "Nichts aufgenommen." and no picture', async () => {
      snipCapture.mockResolvedValue({ status: 'cancelled' });
      render(<ScreenshotTool />);
      fireEvent.click(screen.getByTestId('screenshot-take'));
      expect(await screen.findByText('Nichts aufgenommen.')).toBeInTheDocument();
      expect(screen.queryByTestId('screenshot-preview')).toBeNull();
    });

    it('failed: asks to try again', async () => {
      snipCapture.mockResolvedValue({ status: 'failed' });
      render(<ScreenshotTool />);
      fireEvent.click(screen.getByTestId('screenshot-take'));
      expect(
        await screen.findByText('Die Aufnahme hat nicht geklappt. Probier es noch einmal.'),
      ).toBeInTheDocument();
      expect(screen.queryByTestId('screenshot-preview')).toBeNull();
    });

    it('unsupported falls back to the browser capture and its button', async () => {
      snipCapture.mockResolvedValue({ status: 'unsupported' });
      capture.captureFrame.mockResolvedValue(shot);
      render(<ScreenshotTool />);
      fireEvent.click(screen.getByTestId('screenshot-take'));
      expect(await screen.findByTestId('screenshot-preview')).toBeInTheDocument();
      expect(capture.captureFrame).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('screenshot-take')).toHaveTextContent('Noch einmal aufnehmen');
    });

    it('without the pause Nemo steps out of the picture and no countdown runs', async () => {
      snipCapture.mockResolvedValue(done);
      render(<ScreenshotTool />);
      fireEvent.click(screen.getByTestId('screenshot-take'));
      await screen.findByTestId('screenshot-preview');
      expect(snipCapture).toHaveBeenCalledWith(
        expect.objectContaining({ confirm: 'Übernehmen', cancel: 'Abbrechen' }),
        { hideSelf: true },
      );
      expect(capture.countDown).not.toHaveBeenCalled();
    });

    it('with the pause: countdown first, Nemo stays visible', async () => {
      let release!: () => void;
      capture.countDown.mockImplementation(
        async (_n: number, o: { onTick: (n: number) => void }) => {
          o.onTick(3);
          await new Promise<void>((r) => (release = r));
        },
      );
      snipCapture.mockResolvedValue(done);
      render(<ScreenshotTool />);
      fireEvent.click(screen.getByLabelText('Nach 3 Sekunden aufnehmen'));
      fireEvent.click(screen.getByTestId('screenshot-take'));
      expect(await screen.findByTestId('screenshot-countdown')).toHaveTextContent('Aufnahme in 3');
      expect(snipCapture).not.toHaveBeenCalled();
      release();
      await screen.findByTestId('screenshot-preview');
      expect(capture.countDown).toHaveBeenCalledWith(3, expect.anything());
      expect(snipCapture).toHaveBeenCalledWith(expect.anything(), { hideSelf: false });
      expect(screen.queryByTestId('screenshot-countdown')).toBeNull();
    });

    it('an aborted pause is "Nichts aufgenommen." and never opens the overlay', async () => {
      capture.countDown.mockRejectedValue(new DOMException('cancelled', 'AbortError'));
      render(<ScreenshotTool />);
      fireEvent.click(screen.getByLabelText('Nach 3 Sekunden aufnehmen'));
      fireEvent.click(screen.getByTestId('screenshot-take'));
      expect(await screen.findByText('Nichts aufgenommen.')).toBeInTheDocument();
      expect(snipCapture).not.toHaveBeenCalled();
    });

    it('a snip answered after the sheet closed keeps nothing', async () => {
      let resolve!: (v: unknown) => void;
      snipCapture.mockReturnValue(new Promise((r) => (resolve = r)));
      const { unmount } = render(<ScreenshotTool />);
      fireEvent.click(screen.getByTestId('screenshot-take'));
      await waitFor(() => expect(snipCapture).toHaveBeenCalled());
      unmount();
      resolve(done);
      await new Promise((r) => setTimeout(r, 10));
      expect(URL.createObjectURL).not.toHaveBeenCalled();
      expect(toasts()).toEqual([]);
    });
  });
});
