import { describe, expect, it } from 'vitest';
import { foldTabs } from './Tabs';

// QA 7 HD4: on the phone the row of tabs never scrolls; what does not fit goes behind „Mehr ▾“, the open tab stays.
describe('foldTabs', () => {
  it('keeps every tab when they fit', () => {
    expect(foldTabs([60, 60, 60], 70, 16, 212, 0)).toBeNull();
  });

  it('shows the first tabs that fit beside „Mehr ▾“', () => {
    // 5 tabs of 80 in 300: 80+16 + 80+16 + more 70 = 262 ≤ 300; a third would not fit.
    expect(foldTabs([80, 80, 80, 80, 80], 70, 16, 300, 0)).toEqual([0, 1]);
  });

  it('always shows the open tab, in place of the last that would fit', () => {
    expect(foldTabs([80, 80, 80, 80, 80], 70, 16, 300, 4)).toEqual([0, 4]);
  });

  it('shows at least the open tab', () => {
    expect(foldTabs([200, 200], 70, 16, 120, 1)).toEqual([1]);
  });
});
