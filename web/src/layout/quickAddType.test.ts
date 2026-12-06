import { describe, expect, it } from 'vitest';
import { useUiStore } from '@/stores/ui';
import { quickAddTypeForPath } from './quickAddType';

describe('quickAddTypeForPath', () => {
  it('maps a module page to its capture type, other pages to none', () => {
    expect(quickAddTypeForPath('/calendar')).toBe('event');
    expect(quickAddTypeForPath('/notes/abc')).toBe('note');
    expect(quickAddTypeForPath('/')).toBeUndefined();
    expect(quickAddTypeForPath('/settings')).toBeUndefined();
  });

  it('the sheet keeps the type only while open', () => {
    useUiStore.getState().setQuickAddOpen(true, 'event');
    expect(useUiStore.getState().quickAddType).toBe('event');
    useUiStore.getState().setQuickAddOpen(false);
    expect(useUiStore.getState().quickAddType).toBeUndefined();
  });
});
