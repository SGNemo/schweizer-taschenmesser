// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { revealIn, scrollRoom } from './scrollRoom';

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

describe('revealIn', () => {
  // A plain div whose layout box is stubbed, since jsdom does no layout.
  function box(top: number, bottom: number, scrollTop = 0): HTMLElement {
    const el = document.createElement('div');
    el.getBoundingClientRect = () => ({ top, bottom }) as DOMRect;
    el.scrollTop = scrollTop;
    return el;
  }

  it('scrolls down by the overflow when the element is below the box', () => {
    const column = box(100, 300, 50);
    revealIn(column, box(250, 340));
    expect(column.scrollTop).toBe(90);
  });

  it('scrolls up by the difference when the element is above the box', () => {
    const column = box(100, 300, 50);
    revealIn(column, box(70, 120));
    expect(column.scrollTop).toBe(20);
  });

  it('leaves scrollTop alone when the element is already inside', () => {
    const column = box(100, 300, 50);
    revealIn(column, box(120, 200));
    expect(column.scrollTop).toBe(50);
  });

  it('aligns the top of an element taller than the box (min rule)', () => {
    const column = box(100, 300, 50);
    // Overflow at the bottom is 400, but only 150 brings its top to the box's top.
    revealIn(column, box(250, 700));
    expect(column.scrollTop).toBe(200);
  });
});
