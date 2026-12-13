import { describe, expect, it } from 'vitest';
import { decodeTextBytes, decodeUtf } from './pickFile';

const utf16le = (s: string): Uint8Array => {
  const out = new Uint8Array(2 + s.length * 2);
  out.set([0xff, 0xfe]);
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    out[2 + i * 2] = c & 0xff;
    out[3 + i * 2] = c >> 8;
  }
  return out;
};
const utf16be = (s: string): Uint8Array => {
  const le = utf16le(s);
  const out = new Uint8Array(le.length);
  for (let i = 0; i < le.length; i += 2) [out[i], out[i + 1]] = [le[i + 1]!, le[i]!];
  return out;
};

describe('text decoding of imported files', () => {
  const text = 'Datum;Betrag;Empfänger\n01.10.2026;-12,50;Bäckerei';

  it('reads UTF-16 by its byte order mark, little and big endian', () => {
    for (const decode of [decodeUtf, decodeTextBytes]) {
      expect(decode(utf16le(text))).toBe(text);
      expect(decode(utf16be(text))).toBe(text);
    }
  });

  it('reads UTF-8 with and without BOM and drops the BOM', () => {
    const utf8 = new TextEncoder().encode(text);
    const bom = new Uint8Array([0xef, 0xbb, 0xbf, ...utf8]);
    expect(decodeUtf(utf8)).toBe(text);
    expect(decodeUtf(bom)).toBe(text);
    expect(decodeTextBytes(bom)).toBe(text);
  });

  it('still falls back to Windows-1252 for legacy bank exports', () => {
    expect(decodeTextBytes(new Uint8Array([0x42, 0xe4, 0x63, 0x6b]))).toBe('Bäck');
  });
});
