// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useUnitConversion } from './useUnitConversion';

describe('useUnitConversion', () => {
  it('copies with the decimal mark of the language and without a thousands separator', () => {
    const { result } = renderHook(() => useUnitConversion());
    act(() => result.current.setValue('1234,5'));
    act(() => result.current.setTo(result.current.fromId));
    expect(result.current.result).toBe(1234.5);
    expect(result.current.copyValue).toBe('1234,5');
  });
  it('a new kind starts at its own first units; no number gives no result', () => {
    const { result } = renderHook(() => useUnitConversion());
    act(() => result.current.setTo(result.current.fromId));
    act(() => result.current.setKind('temperature'));
    expect(result.current.fromId).toBe(result.current.units[0]!.id);
    expect(result.current.toId).toBe(result.current.units[1]!.id);
    act(() => result.current.setValue('abc'));
    expect(result.current.result).toBeUndefined();
    expect(result.current.copyValue).toBeUndefined();
  });
});
