import { describe, expect, it } from 'vitest';
import { builtinBeyondChat, localModelGap, localModelOffered } from './availability';

describe('localModelGap', () => {
  it('names the case the user is in', () => {
    expect(localModelGap({ unavailable: 'platform' }, 'web', 'stable')).toBe('browser');
    expect(localModelGap({ unavailable: 'platform' }, 'android', 'dev')).toBe('android');
    expect(localModelGap({ unavailable: 'build' }, 'desktop', 'dev')).toBe('testBuild');
    expect(localModelGap({ unavailable: 'build' }, 'desktop', 'stable')).toBe('build');
    expect(localModelGap({ unavailable: 'cpu' }, 'desktop', 'dev')).toBe('cpu');
    expect(localModelGap({}, 'desktop', 'dev')).toBeUndefined();
    // a 64-bit phone with the model built in
    expect(localModelGap({}, 'android', 'stable')).toBeUndefined();
    expect(localModelGap({ unavailable: 'build' }, 'android', 'dev')).toBe('testBuild');
  });

  it('offers the model only when the build has it', () => {
    expect(localModelOffered(undefined)).toBe(false);
    expect(localModelOffered({ unavailable: 'build' })).toBe(false);
    expect(localModelOffered({})).toBe(true);
  });

  it('keeps the phone to the chat', () => {
    expect(builtinBeyondChat('android')).toBe(false);
    expect(builtinBeyondChat('desktop')).toBe(true);
    expect(builtinBeyondChat('web')).toBe(true);
  });
});
