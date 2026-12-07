// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { scrollRoom } from './scrollRoom';

function main(clientHeight: number, paddingBottom?: string): HTMLElement {
  const el = document.createElement('div');
  Object.defineProperty(el, 'clientHeight', { value: clientHeight });
  if (paddingBottom) el.style.paddingBottom = paddingBottom;
  document.body.append(el);
  return el;
}

describe('scrollRoom', () => {
  it('is the scroll area height minus its bottom padding', () => {
    expect(scrollRoom(main(600, '32px'))).toBe(568);
  });

  it('floors fractional results', () => {
    expect(scrollRoom(main(600.7, '32px'))).toBe(568);
  });

  it('treats a missing padding as 0', () => {
    expect(scrollRoom(main(600))).toBe(600);
  });

  it('is never negative', () => {
    expect(scrollRoom(main(20, '32px'))).toBe(0);
  });
});
