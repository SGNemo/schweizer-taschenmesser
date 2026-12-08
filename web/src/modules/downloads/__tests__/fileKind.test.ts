import { describe, expect, it } from 'vitest';
import { extensionOf, kindOf, KIND_ICON } from '../components/fileKind';

describe('extensionOf', () => {
  it('reads the extension in lower case', () => {
    expect(extensionOf('Handbuch.PDF')).toBe('pdf');
    expect(extensionOf('a.tar.gz')).toBe('gz');
  });

  it('is null without an extension or with only a leading dot', () => {
    expect(extensionOf('linux-12')).toBeNull();
    expect(extensionOf('.bashrc')).toBeNull();
    expect(extensionOf('ende.')).toBeNull();
  });
});

describe('kindOf', () => {
  it('maps known extensions to their kind, case-insensitively', () => {
    expect(kindOf('a.iso')).toBe('disc');
    expect(kindOf('A.ISO')).toBe('disc');
    expect(kindOf('x.zip')).toBe('archive');
    expect(kindOf('handbuch.pdf')).toBe('document');
    expect(kindOf('z.xlsx')).toBe('sheet');
    expect(kindOf('f.jpg')).toBe('image');
    expect(kindOf('s.flac')).toBe('audio');
    expect(kindOf('v.mkv')).toBe('video');
    expect(kindOf('setup.exe')).toBe('app');
  });

  it('an unknown extension is a plain file', () => {
    expect(kindOf('x.unbekannt')).toBe('file');
  });

  it('a name without extension is a file, or a folder for a torrent', () => {
    expect(kindOf('.bashrc')).toBe('file');
    expect(kindOf('linux-12')).toBe('file');
    expect(kindOf('linux-12', 'folder')).toBe('folder');
    expect(kindOf('a.iso', 'folder')).toBe('disc');
  });

  it('every kind has an icon', () => {
    for (const k of [
      'disc',
      'archive',
      'document',
      'sheet',
      'image',
      'audio',
      'video',
      'app',
      'folder',
      'file',
    ] as const) {
      expect(KIND_ICON[k]).toBeTruthy();
    }
  });
});
