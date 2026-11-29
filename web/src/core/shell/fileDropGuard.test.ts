// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { installFileDropGuard } from './fileDropGuard';

function dragEvent(type: string, types: string[]) {
  const e = new Event(type, { cancelable: true }) as Event & { dataTransfer: { types: string[] } };
  Object.defineProperty(e, 'dataTransfer', { value: { types } });
  return e;
}

describe('file drop guard', () => {
  it('cancels a file drop (no navigation to the file), leaves in-page drags alone', () => {
    const target = new EventTarget() as unknown as Window;
    installFileDropGuard(target);
    const file = dragEvent('drop', ['Files']);
    target.dispatchEvent(file);
    expect(file.defaultPrevented).toBe(true);
    const over = dragEvent('dragover', ['Files']);
    target.dispatchEvent(over);
    expect(over.defaultPrevented).toBe(true);
    const row = dragEvent('drop', ['text/plain']);
    target.dispatchEvent(row);
    expect(row.defaultPrevented).toBe(false);
  });

  it('a file dropped on a native file field is left to the field', () => {
    installFileDropGuard(window);
    const input = document.createElement('input');
    input.type = 'file';
    document.body.append(input);
    const e = dragEvent('drop', ['Files']);
    Object.defineProperty(e, 'bubbles', { value: true });
    const bubbling = new Event('drop', { cancelable: true, bubbles: true });
    Object.defineProperty(bubbling, 'dataTransfer', { value: { types: ['Files'] } });
    input.dispatchEvent(bubbling);
    expect(bubbling.defaultPrevented).toBe(false);
    input.remove();
  });
});
