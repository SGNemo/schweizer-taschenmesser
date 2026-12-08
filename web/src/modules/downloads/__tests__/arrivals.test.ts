import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setNow } from '@/core/time/now';
import { hostOf, sendableAddress, markNew, noteJobs, resetSeen, seenAt } from '../lib/arrivals';

beforeEach(() => {
  resetSeen();
  setNow(() => 5000);
});
afterEach(() => setNow());

describe('first-seen ordering', () => {
  it('the first snapshot counts as old (0), later ids get the moment they appear', () => {
    noteJobs([1, 2]);
    expect(seenAt(1)).toBe(0);
    expect(seenAt(2)).toBe(0);
    setNow(() => 9000);
    noteJobs([1, 2, 7]);
    expect(seenAt(7)).toBe(9000);
    expect(seenAt(1)).toBe(0);
    // an id already seen keeps its first moment
    setNow(() => 12000);
    noteJobs([7]);
    expect(seenAt(7)).toBe(9000);
  });

  it('an empty first snapshot still ends the baseline', () => {
    noteJobs([]);
    noteJobs([3]);
    expect(seenAt(3)).toBe(5000);
  });

  it('an unknown id is 0; resetSeen forgets everything', () => {
    expect(seenAt(99)).toBe(0);
    noteJobs([1]);
    noteJobs([2]);
    resetSeen();
    expect(seenAt(2)).toBe(0);
    noteJobs([4]);
    expect(seenAt(4)).toBe(0);
  });
});

describe('hostOf', () => {
  it('gives the host without www', () => {
    expect(hostOf('https://www.example.org/a/b.zip')).toBe('example.org');
    expect(hostOf('http://dateien.example.org:8080/x')).toBe('dateien.example.org');
  });

  it('gives null for something that is no address', () => {
    expect(hostOf('not an address')).toBeNull();
    expect(hostOf('')).toBeNull();
    expect(hostOf('file:///C:/a.zip')).toBeNull();
  });
});

describe('markNew', () => {
  it('a marked id is new now, and noteJobs does not overwrite it', () => {
    noteJobs([1]);
    setNow(() => 7000);
    markNew(2);
    expect(seenAt(2)).toBe(7000);
    setNow(() => 8000);
    noteJobs([1, 2]);
    expect(seenAt(2)).toBe(7000);
    expect(seenAt(1)).toBe(0);
  });
});

describe('sendableAddress', () => {
  it('gives a plain web address whole', () => {
    expect(sendableAddress('https://example.org/files/a.zip')).toBe(
      'https://example.org/files/a.zip',
    );
    expect(sendableAddress('http://example.org:8080/a')).toBe('http://example.org:8080/a');
  });

  it('gives nothing for an address with user, query or fragment: never a token, never a dead link', () => {
    expect(sendableAddress('https://user:pw@example.org/a.zip')).toBeNull();
    expect(sendableAddress('https://example.org/download.php?id=42')).toBeNull();
    expect(sendableAddress('https://example.org/a.zip#part')).toBeNull();
    expect(sendableAddress('https://example.org/a.zip?')).toBeNull();
  });

  it('gives null for anything but a web address', () => {
    expect(sendableAddress('magnet:?xt=urn:btih:abc')).toBeNull();
    expect(sendableAddress('not an address')).toBeNull();
  });
});
