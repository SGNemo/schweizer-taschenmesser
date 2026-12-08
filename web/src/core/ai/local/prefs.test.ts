// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { getLocalPrefs, recordLocalSpeed, writeLocalPrefs } from './prefs';

beforeEach(() => {
  localStorage.clear();
  writeLocalPrefs({ file: 'a.gguf', speed: undefined });
});

describe('recordLocalSpeed', () => {
  it('stores nothing for an answer shorter than 16 tokens', () => {
    recordLocalSpeed('a.gguf', { generatedTokens: 15, generateMs: 500 });
    expect(getLocalPrefs().speed).toBeUndefined();
  });

  it('stores tokens per second with one decimal per file', () => {
    recordLocalSpeed('a.gguf', { generatedTokens: 100, generateMs: 3000 });
    expect(getLocalPrefs().speed).toEqual({ 'a.gguf': 33.3 });
    recordLocalSpeed('b.gguf', { generatedTokens: 20, generateMs: 1000 });
    expect(getLocalPrefs().speed).toEqual({ 'a.gguf': 33.3, 'b.gguf': 20 });
  });

  it('ignores a missing duration', () => {
    recordLocalSpeed('a.gguf', { generatedTokens: 100, generateMs: 0 });
    expect(getLocalPrefs().speed).toBeUndefined();
  });
});
