// @vitest-environment jsdom
import { act, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { enableModule } from '@/core/modules/activation';
import { setPlatform } from '@/core/platform';
import { createWebPlatform } from '@/core/platform/web';
import { setSettings } from '@/core/settings/settings';
import { ShortcutSheet } from '@/layout/ShortcutSheet';
import { useUiStore } from '@/stores/ui';
import { mailShortcutItems, PLAIN_MAIL_KEYS, SHIFT_MAIL_KEYS } from '../keys';
import manifest from '../manifest';
import { settings } from '../settings';
import { mailKeyOf } from '../useMailKeys';

const press = (key: string, shiftKey = false) =>
  mailKeyOf({
    key,
    shiftKey,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    target: document.body,
    defaultPrevented: false,
  });

describe('mail keys in the ? sheet', () => {
  it('lists every key the mail page answers to, once, and nothing else', () => {
    const handled = new Set([...Object.values(PLAIN_MAIL_KEYS), ...Object.values(SHIFT_MAIL_KEYS)]);
    const listed = mailShortcutItems().map((i) => i.id);
    expect(new Set(listed).size).toBe(listed.length);
    expect(new Set(listed)).toEqual(handled);
  });

  it('shows each key as the cap that really triggers it', () => {
    for (const item of mailShortcutItems()) {
      expect(item.text).not.toBe('');
      const cap = item.keys[item.keys.length - 1]!;
      const shifted = item.keys.length === 2;
      if (shifted) expect(item.keys[0]).toBe('Umschalt');
      const key = /^[A-Z]$/.test(cap) && !shifted ? cap.toLowerCase() : cap;
      expect(press(key, shifted || /^[#!/]$/.test(cap)), item.id).toBe(item.id);
    }
  });

  it('comes in through the manifest, not an import between modules', () => {
    expect(manifest.contributions?.shortcuts?.items().map((i) => i.id)).toEqual(
      mailShortcutItems().map((i) => i.id),
    );
    expect(manifest.contributions?.shortcuts?.setting).toBe('shortcuts');
    expect(settings.defaults).toHaveProperty('shortcuts', true);
  });
});

describe('ShortcutSheet with the mail module (desktop only)', () => {
  afterEach(() => setPlatform(createWebPlatform()));
  beforeEach(async () => {
    setPlatform({ ...createWebPlatform(), kind: 'desktop', isNative: true });
    await db.table('_modules').clear();
    await db.table('_settings').clear();
    act(() => useUiStore.getState().setShortcutsOpen(true));
  });

  it('has a mail group while mail is on, and none once its keys are switched off', async () => {
    await enableModule(manifest);
    const { unmount } = render(<ShortcutSheet />);
    const heading = await screen.findByRole('heading', { name: 'E-Mail (auf der Mail-Seite)' });
    const list = heading.nextElementSibling as HTMLElement;
    for (const item of mailShortcutItems()) expect(within(list).getByText(item.text)).toBeTruthy();
    await act(() => setSettings('module.mail', { shortcuts: false }, settings.defaults));
    await expect
      .poll(() => screen.queryByRole('heading', { name: 'E-Mail (auf der Mail-Seite)' }))
      .toBeNull();
    unmount();
  });

  it('has no mail group while the module is off', async () => {
    render(<ShortcutSheet />);
    await screen.findByText('Diese Übersicht');
    expect(screen.queryByRole('heading', { name: 'E-Mail (auf der Mail-Seite)' })).toBeNull();
  });
});
