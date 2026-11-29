import { describe, expect, it } from 'vitest';
import { checkBankFile, checkBankRows, MAX_BANK_BYTES } from '../checkFile';

describe('checks before reading', () => {
  it('a known extension (any case) passes, anything else is unknown', () => {
    for (const name of ['a.csv', 'b.XML', 'c.ofx', 'd.qif'])
      expect(checkBankFile({ name, size: 10 })).toBe('ok');
    expect(checkBankFile({ name: 'auszug.pdf', size: 10 })).toBe('unknown');
    expect(checkBankFile({ name: 'csv', size: 10 })).toBe('unknown');
  });
  it('5 MB passes, 5 MB + 1 byte is too large', () => {
    expect(checkBankFile({ name: 'a.csv', size: MAX_BANK_BYTES })).toBe('ok');
    expect(checkBankFile({ name: 'a.csv', size: MAX_BANK_BYTES + 1 })).toBe('tooLarge');
  });
  it('2 000 rows pass, 2 001 are too many (refused, never truncated)', () => {
    expect(checkBankRows(2000)).toBe('ok');
    expect(checkBankRows(2001)).toBe('tooMany');
  });
});
