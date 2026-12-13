// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { t } from '@/strings';
import { isReadAidKey, isReadAidKeys, readAidKeyActive } from './shortcuts';

const key = (init: Partial<KeyboardEventInit> = {}, target: EventTarget = document.body) => {
  const e = new KeyboardEvent('keydown', { key: 'l', code: 'KeyL', altKey: true, ...init });
  Object.defineProperty(e, 'target', { value: target });
  return e;
};

describe('Alt+L (reading aid)', () => {
  it('finds its row in the overview by meaning, whatever the spelling of the caps', () => {
    expect(isReadAidKeys(['Alt', 'L'])).toBe(true);
    expect(isReadAidKeys(['Option', 'l'])).toBe(true);
    expect(isReadAidKeys(['⌥', 'L'])).toBe(true);
    expect(isReadAidKeys(['Alt', 'Pos1'])).toBe(false);
    expect(isReadAidKeys(['L'])).toBe(false);
    // exactly one row of the overview is it
    expect(t.shortcuts.items.filter((i) => isReadAidKeys(i.keys))).toHaveLength(1);
  });

  it('fires for Alt+L outside text fields on other keyboards', () => {
    expect(isReadAidKey(key(), false)).toBe(true);
    expect(isReadAidKey(key({ key: '¬' }), false)).toBe(true); // layout-independent via code
  });

  it('never on Apple keyboards, where Option+L types „@“', () => {
    expect(readAidKeyActive(true)).toBe(false);
    expect(readAidKeyActive(false)).toBe(true);
    expect(isReadAidKey(key({ key: '@' }), true)).toBe(false);
  });

  it('never in a text field, textarea or editable content', () => {
    const input = document.createElement('input');
    const area = document.createElement('textarea');
    const box = document.createElement('input');
    box.type = 'checkbox';
    expect(isReadAidKey(key({}, input), false)).toBe(false);
    expect(isReadAidKey(key({}, area), false)).toBe(false);
    expect(isReadAidKey(key({}, box), false)).toBe(true);
  });

  it('not with another modifier or another key', () => {
    expect(isReadAidKey(key({ ctrlKey: true }), false)).toBe(false);
    expect(isReadAidKey(key({ shiftKey: true }), false)).toBe(false);
    expect(isReadAidKey(key({ altKey: false }), false)).toBe(false);
    expect(isReadAidKey(key({ code: 'KeyK' }), false)).toBe(false);
  });
});
