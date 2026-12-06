// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetStartKeys, startKeyIssue } from '@/core/keyboard/hotkeyStart';
import { setPlatform } from '@/core/platform';
import { createFakeSnip } from '@/core/platform/fakeSnip';
import { createWebPlatform } from '@/core/platform/web';
import * as toolState from '@/core/tools/state';
import { t } from '@/strings';
import {
  applySnipHotkey,
  readSnipHotkey,
  snipKeyTexts,
  useSnipKey,
  writeSnipHotkey,
} from './hotkey';

describe('snip hotkey', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });
  afterEach(() => setPlatform(undefined));

  it('is off by default and stored per device', () => {
    expect(readSnipHotkey()).toBe('');
    writeSnipHotkey('Ctrl+Shift+S');
    expect(localStorage.getItem('tm-snip-hotkey')).toBe('Ctrl+Shift+S');
    expect(readSnipHotkey()).toBe('Ctrl+Shift+S');
    writeSnipHotkey('');
    expect(localStorage.getItem('tm-snip-hotkey')).toBeNull();
  });

  it('hands the overlay and notice texts in the current language to the shell', () => {
    const s = t.tools.screenshot;
    expect(snipKeyTexts()).toEqual({
      overlay: {
        idle: s.overlayIdle,
        adjust: s.overlayAdjust,
        confirm: s.overlayConfirm,
        cancel: s.stop,
      },
      title: s.name,
      copied: s.keyCopied,
      notCopied: s.keyNotCopied,
      failed: s.failed,
    });
  });

  it('registers through the native snip, and refuses a key where there is none', async () => {
    const snip = createFakeSnip();
    const setHotkey = vi.spyOn(snip, 'setHotkey');
    setPlatform({ ...createWebPlatform(), snip });
    expect(await applySnipHotkey('Ctrl+Shift+S')).toBeNull();
    expect(setHotkey).toHaveBeenLastCalledWith('Ctrl+Shift+S', snipKeyTexts());
    expect(await applySnipHotkey('')).toBeNull();
    expect(setHotkey).toHaveBeenLastCalledWith(null, snipKeyTexts());

    setPlatform({ ...createWebPlatform(), snip: undefined });
    expect(await applySnipHotkey('Ctrl+Shift+S')).toBe('failed');
    expect(await applySnipHotkey('')).toBeNull();
  });
});

describe('snip key at start', () => {
  afterEach(() => {
    setPlatform(undefined);
    resetStartKeys();
    localStorage.clear();
  });

  it('reports a stored key another program owns, and clears it once the key works', async () => {
    const snip = createFakeSnip();
    const setHotkey = vi.spyOn(snip, 'setHotkey').mockResolvedValue('taken');
    setPlatform({ ...createWebPlatform(), snip });
    vi.spyOn(toolState, 'useTools').mockReturnValue({
      active: [{ id: 'screenshot' }],
    } as unknown as ReturnType<typeof toolState.useTools>);
    writeSnipHotkey('Ctrl+Shift+S');
    renderHook(() => useSnipKey());
    await waitFor(() =>
      expect(startKeyIssue('snip')).toEqual({ accelerator: 'Ctrl+Shift+S', code: 'taken' }),
    );
    setHotkey.mockResolvedValue(null);
    act(() => writeSnipHotkey('Ctrl+Shift+Y'));
    await waitFor(() => expect(startKeyIssue('snip')).toBeNull());
  });
});
