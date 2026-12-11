// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readAttentionReserve, rememberAttentionReserve } from './attentionReserve';

const KEY = 'tm-attention-reserve';

function setWidth(width: number): void {
  vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(width);
}

beforeEach(() => {
  localStorage.clear();
  setWidth(800);
});

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('attention reserve', () => {
  it('reads back the remembered height for the same width', () => {
    rememberAttentionReserve(120.456);
    expect(readAttentionReserve()).toBe(120.46);
  });

  it('is undefined for another width', () => {
    rememberAttentionReserve(120);
    setWidth(1024);
    expect(readAttentionReserve()).toBeUndefined();
  });

  it('is undefined when nothing was remembered', () => {
    expect(readAttentionReserve()).toBeUndefined();
  });

  it('forgets on undefined', () => {
    rememberAttentionReserve(120);
    rememberAttentionReserve(undefined);
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(readAttentionReserve()).toBeUndefined();
  });

  it('does not store nonsense, zero or oversized heights (and forgets the old one)', () => {
    for (const bad of [0, -5, 2000, 5000, Number.NaN, Number.POSITIVE_INFINITY]) {
      rememberAttentionReserve(120);
      rememberAttentionReserve(bad);
      expect(localStorage.getItem(KEY)).toBeNull();
    }
  });

  it('does not trust bad stored values', () => {
    const w = window.innerWidth;
    for (const saved of [
      { w, h: 0 },
      { w, h: -3 },
      { w, h: 2000 },
      { w, h: 99999 },
      { w, h: '120' },
      { w },
      { h: 120 },
      'text',
      42,
    ]) {
      localStorage.setItem(KEY, JSON.stringify(saved));
      expect(readAttentionReserve()).toBeUndefined();
    }
  });

  it('is undefined for broken JSON', () => {
    localStorage.setItem(KEY, '{not json');
    expect(readAttentionReserve()).toBeUndefined();
  });
});
