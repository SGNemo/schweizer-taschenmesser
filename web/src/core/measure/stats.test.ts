import { describe, expect, it } from 'vitest';
import {
  CATEGORIES,
  classifyFrames,
  estimateRefresh,
  fileBase,
  frameBuckets,
  groupBursts,
  percentile,
  scriptName,
  summarize,
} from './stats';

describe('measure stats', () => {
  it('takes nearest-rank percentiles', () => {
    const asc = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(percentile(asc, 50)).toBe(5);
    expect(percentile(asc, 95)).toBe(10);
    expect(percentile([], 50)).toBe(0);
    expect(summarize([3, 1, 2])).toMatchObject({ count: 3, sum: 6, p50: 2, max: 3 });
  });

  it('snaps the median frame delta to a common refresh rate', () => {
    expect(estimateRefresh([16.6, 16.7, 16.8, 40]).hz).toBe(60);
    expect(estimateRefresh([6.9, 7, 6.95]).hz).toBe(144);
    expect(estimateRefresh([]).hz).toBe(60);
  });

  it('counts long frames and the longest run of dropped frames', () => {
    const i = 1000 / 60;
    const b = frameBuckets([i, 2 * i, 3 * i, i, 4 * i], i);
    expect(b.over15).toBe(3);
    expect(b.over3).toBe(1);
    // 2i and 3i are adjacent: 1 + 2 missed vsyncs
    expect(b.longestDropRun).toBe(3);
  });

  it('groups resize events into bursts by a 300 ms gap', () => {
    const bursts = groupBursts([0, 100, 350, 1000, 1200]);
    expect(bursts.map((b) => b.count)).toEqual([3, 2]);
    expect(bursts[0]).toMatchObject({ first: 0, last: 2, start: 0, end: 350 });
  });

  it('classifies frames with resize before navigation before scroll before typing', () => {
    const cats = classifyFrames([100, 500, 900, 1300, 2000], {
      resize: [90],
      scroll: [880],
      typing: [1290],
      navigation: [[400, 600]],
    });
    expect([...cats].map((c) => CATEGORIES[c])).toEqual([
      'resize',
      'navigation',
      'scroll',
      'typing',
      'idle',
    ]);
  });

  it('keeps file names and script names without origins, ids or classes', () => {
    expect(fileBase('https://tauri.localhost/assets/index-AbC.js?v=1#x')).toBe('index-AbC.js');
    expect(scriptName(undefined, 'BUTTON#save.primary.onclick')).toBe('BUTTON.onclick');
    expect(scriptName(undefined, 'https://example.org/a/b.js')).toBe('b.js');
    expect(scriptName('render', 'x')).toBe('render');
  });
});
