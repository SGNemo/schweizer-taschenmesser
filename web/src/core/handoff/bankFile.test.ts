import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  offerSharedBankFile,
  onSharedBankFile,
  resetSharedBankFiles,
  takeSharedBankFiles,
} from './bankFile';

const file = (name: string) => ({
  name,
  size: 1,
  read: async () => new ArrayBuffer(1),
  release: () => undefined,
});

describe('shared bank file hand-off', () => {
  afterEach(resetSharedBankFiles);

  it('hands over every offered file once, oldest first, and tells the listener', () => {
    const seen = vi.fn();
    const off = onSharedBankFile(seen);
    offerSharedBankFile(file('a.csv'));
    offerSharedBankFile(file('b.csv'));
    expect(seen).toHaveBeenCalledTimes(2);
    expect(takeSharedBankFiles().map((f) => f.name)).toEqual(['a.csv', 'b.csv']);
    expect(takeSharedBankFiles()).toEqual([]);
    off();
    offerSharedBankFile(file('c.csv'));
    expect(seen).toHaveBeenCalledTimes(2);
  });
});
