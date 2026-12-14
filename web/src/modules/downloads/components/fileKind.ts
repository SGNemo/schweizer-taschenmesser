import type { IconName } from '@/ui/icons';

/** What a file is, read from its name: the tile's plate draws it (P2: the picture carries the kind). */
export type FileKind =
  | 'disc'
  | 'archive'
  | 'document'
  | 'sheet'
  | 'image'
  | 'audio'
  | 'video'
  | 'app'
  | 'folder'
  | 'file';

const EXTENSIONS: Record<FileKind, readonly string[]> = {
  disc: ['iso', 'img', 'dmg', 'vhd', 'vhdx'],
  archive: ['zip', '7z', 'rar', 'tar', 'gz', 'tgz', 'xz', 'bz2', 'zst', 'cab'],
  document: ['pdf', 'doc', 'docx', 'odt', 'rtf', 'txt', 'md', 'epub', 'ppt', 'pptx', 'odp'],
  sheet: ['xls', 'xlsx', 'ods', 'csv', 'tsv'],
  image: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'heic', 'avif', 'bmp', 'tif', 'tiff'],
  audio: ['mp3', 'flac', 'ogg', 'oga', 'opus', 'wav', 'm4a', 'aac'],
  video: ['mp4', 'mkv', 'webm', 'avi', 'mov', 'm4v', 'wmv'],
  app: ['exe', 'msi', 'msix', 'appx', 'apk', 'deb', 'rpm', 'appimage', 'flatpak'],
  folder: [],
  file: [],
};

const BY_EXTENSION = new Map<string, FileKind>(
  (Object.entries(EXTENSIONS) as [FileKind, readonly string[]][]).flatMap(([kind, exts]) =>
    exts.map((e) => [e, kind] as const),
  ),
);

export const KIND_ICON: Record<FileKind, IconName> = {
  disc: 'disk',
  archive: 'package',
  document: 'text',
  sheet: 'grid',
  image: 'image',
  audio: 'music',
  video: 'play',
  app: 'monitor',
  folder: 'folder',
  file: 'file',
};

/** The extension in lower case ("ISO" → "iso"), or `null` for a name without one (".bashrc", "linux-12", "mint-21.3"). */
export function extensionOf(name: string): string | null {
  // at least one letter: "Linux Mint 21.3" or "tool-1.2" end in a version, not an extension
  const m = /\.(?=[a-z0-9]*[a-z])([a-z0-9]{1,9})$/i.exec(name.trim());
  if (!m || m.index === 0) return null;
  return m[1]!.toLowerCase();
}

/**
 * The kind of a file by its extension. A torrent without an extension is a folder of files (`folder`); a plain
 * download without one stays a `file`.
 */
export function kindOf(name: string, noExtension: 'file' | 'folder' = 'file'): FileKind {
  const ext = extensionOf(name);
  if (!ext) return noExtension;
  return BY_EXTENSION.get(ext) ?? 'file';
}
