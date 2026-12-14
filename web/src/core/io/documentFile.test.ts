import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DOCUMENT_MAX_BYTES,
  PLAIN_EXTENSIONS,
  documentRefusal,
  documentTitle,
  isPlainName,
  mimeOfName,
} from './documentFile';

describe('isPlainName', () => {
  it('accepts plain types, any case', () => {
    expect(isPlainName('a.pdf')).toBe(true);
    expect(isPlainName('Foto.JPG')).toBe(true);
  });

  it('refuses other types, double extensions, no extension and a bare dot-name', () => {
    expect(isPlainName('setup.exe')).toBe(false);
    expect(isPlainName('a.pdf.exe')).toBe(false);
    expect(isPlainName('README')).toBe(false);
    expect(isPlainName('.pdf')).toBe(false);
  });
});

describe('documentRefusal', () => {
  it('refuses by type first, then by size; null at exactly 10 MB', () => {
    expect(documentRefusal('a.exe', 1)).toBe('type');
    expect(documentRefusal('a.pdf', DOCUMENT_MAX_BYTES + 1)).toBe('too-large');
    expect(documentRefusal('a.pdf', DOCUMENT_MAX_BYTES)).toBeNull();
  });
});

describe('documentTitle', () => {
  it('drops only the last extension', () => {
    expect(documentTitle('Rechnung März.pdf')).toBe('Rechnung März');
    expect(documentTitle('a.b.pdf')).toBe('a.b');
    expect(documentTitle('README')).toBe('README');
  });
});

describe('mimeOfName', () => {
  it('gives the type of a plain file and empty for anything else', () => {
    expect(mimeOfName('a.pdf')).toBe('application/pdf');
    expect(mimeOfName('a.JPG')).toBe('image/jpeg');
    expect(mimeOfName('a.exe')).toBe('');
    expect(mimeOfName('README')).toBe('');
  });
});

describe('allow-list drift guard', () => {
  it('equals the exchange shell’s OPENABLE list (same set, same order)', () => {
    const rs = readFileSync(
      resolve(__dirname, '../../../src-tauri/crates/lan-sync/src/exchange/name.rs'),
      'utf8',
    );
    const body = /const OPENABLE: &\[&str\] = &\[([\s\S]*?)\];/.exec(rs)?.[1] ?? '';
    const rust = [...body.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    expect(rust.length).toBeGreaterThan(0);
    expect(rust).toEqual([...PLAIN_EXTENSIONS]);
  });

  it('has the shell’s read limit', () => {
    const rs = readFileSync(resolve(__dirname, '../../../src-tauri/src/file_read.rs'), 'utf8');
    expect(rs).toContain('pub const MAX_BYTES: u64 = 10 * 1024 * 1024;');
    expect(DOCUMENT_MAX_BYTES).toBe(10 * 1024 * 1024);
  });
});
