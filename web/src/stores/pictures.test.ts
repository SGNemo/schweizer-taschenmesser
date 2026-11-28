// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

/** "Bilder" (living scenes, package 0): device-local `tm-pictures`, `<html data-pictures>`, `tm-pictures-off`. */
async function freshStore() {
  vi.resetModules();
  return import('./ui');
}

afterEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.pictures;
});

describe('pictures setting', () => {
  it('defaults to "Verspielt"', async () => {
    const { useUiStore } = await freshStore();
    expect(useUiStore.getState().pictures).toBe('playful');
  });

  it('persists the choice, sets data-pictures and the default removes the key', async () => {
    const { useUiStore } = await freshStore();
    useUiStore.getState().setPictures('tidy');
    expect(localStorage.getItem('tm-pictures')).toBe('tidy');
    expect(document.documentElement.dataset.pictures).toBe('tidy');
    // survives a reload
    const again = await freshStore();
    expect(again.useUiStore.getState().pictures).toBe('tidy');
    again.useUiStore.getState().setPictures('playful');
    expect(localStorage.getItem('tm-pictures')).toBeNull();
    expect(document.documentElement.dataset.pictures).toBe('playful');
  });

  it('an invalid stored value reads as the default', async () => {
    localStorage.setItem('tm-pictures', 'off');
    const { useUiStore } = await freshStore();
    expect(useUiStore.getState().pictures).toBe('playful');
  });

  it('a blocked storage reads as the default', async () => {
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    try {
      const { useUiStore } = await freshStore();
      expect(useUiStore.getState().pictures).toBe('playful');
    } finally {
      get.mockRestore();
    }
  });

  it('remembers the last value other than tidy (the palette toggle returns to it)', async () => {
    const { useUiStore } = await freshStore();
    useUiStore.getState().setPictures('subtle');
    useUiStore.getState().setPictures('tidy');
    expect(useUiStore.getState().lastPictures).toBe('subtle');
  });

  it('picturesOff reads the device-local list of module ids', async () => {
    const { picturesOff } = await freshStore();
    expect(picturesOff('habits')).toBe(false);
    localStorage.setItem('tm-pictures-off', JSON.stringify(['habits']));
    expect(picturesOff('habits')).toBe(true);
    expect(picturesOff('todos')).toBe(false);
    localStorage.setItem('tm-pictures-off', 'not json');
    expect(picturesOff('habits')).toBe(false);
  });
});
