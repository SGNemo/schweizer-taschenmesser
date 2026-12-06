// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { reportStartKey, resetStartKeys, startKeyIssue, useStartKeyIssue } from './hotkeyStart';

describe('start key issues', () => {
  afterEach(() => resetStartKeys());

  it('keeps a refusal per key and clears it on success or without a key', () => {
    reportStartKey('snip', 'Ctrl+Shift+S', 'taken');
    reportStartKey('voice', 'Ctrl+Alt+V', 'failed');
    expect(startKeyIssue('snip')).toEqual({ accelerator: 'Ctrl+Shift+S', code: 'taken' });
    expect(startKeyIssue('voice')).toEqual({ accelerator: 'Ctrl+Alt+V', code: 'failed' });
    reportStartKey('snip', 'Ctrl+Shift+S', null);
    expect(startKeyIssue('snip')).toBeNull();
    reportStartKey('voice', '', 'failed');
    expect(startKeyIssue('voice')).toBeNull();
  });

  it('shows only for the key that is still set, and the same refusal again changes nothing', () => {
    let renders = 0;
    const { result, rerender } = renderHook(
      ({ value }: { value: string }) => {
        renders++;
        return useStartKeyIssue('snip', value);
      },
      { initialProps: { value: 'Ctrl+Shift+S' } },
    );
    expect(result.current).toBeNull();
    act(() => reportStartKey('snip', 'Ctrl+Shift+S', 'taken'));
    expect(result.current).toEqual({ accelerator: 'Ctrl+Shift+S', code: 'taken' });
    const after = renders;
    act(() => reportStartKey('snip', 'Ctrl+Shift+S', 'taken'));
    expect(renders).toBe(after);
    // Another key was chosen in the field: the old refusal no longer applies.
    rerender({ value: 'Ctrl+Shift+Y' });
    expect(result.current).toBeNull();
  });
});
