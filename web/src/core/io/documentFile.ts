/**
 * „Zu Unterlagen …“ (package L1b): which file that arrived (a finished web download, a file from the phone) may be
 * copied into the documents module. The same allow-list as „Öffnen“ in the exchange
 * (`crates/lan-sync/src/exchange/name.rs` `OPENABLE`) and the documents module's own limit (`src-tauri/src/file_read.rs`
 * `MAX_BYTES`), both pinned by `documentFile.test.ts`. The page only decides whether to offer the entry; the shell checks both again before it reads a byte
 * (`src-tauri/src/file_read.rs`).
 */

/** The documents module's limit for one file (10 MB; `modules/vault/logic.ts` `MAX_FILE_BYTES`). */
export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

/** Harmless types by the last extension (lower case, the Rust list's order) and their type. */
const MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  avif: 'image/avif',
  bmp: 'image/bmp',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  opus: 'audio/opus',
  flac: 'audio/flac',
  wav: 'audio/wav',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  webm: 'video/webm',
  pdf: 'application/pdf',
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt: 'application/vnd.oasis.opendocument.text',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  odp: 'application/vnd.oasis.opendocument.presentation',
};

/** Harmless types, by the last extension (lower case). */
export const PLAIN_EXTENSIONS: readonly string[] = Object.keys(MIME);

/** The last extension in lower case, or `null` (none, or a name that is only a dot-name). */
function extension(name: string): string | null {
  const dot = name.lastIndexOf('.');
  if (dot <= 0 || dot === name.length - 1) return null;
  return name.slice(dot + 1).toLowerCase();
}

/** Whether the name is of a harmless type (the exchange's „Öffnen“ list). */
export function isPlainName(name: string): boolean {
  const ext = extension(name);
  return ext !== null && PLAIN_EXTENSIONS.includes(ext);
}

/** The type of a harmless file by its name; empty for anything else. */
export function mimeOfName(name: string): string {
  const ext = extension(name);
  return (ext && MIME[ext]) || '';
}

/** Why a file may not go into the documents: `type` (not on the list), `too-large`; `null` when it may. */
export type DocumentRefusal = 'type' | 'too-large';

export function documentRefusal(name: string, size: number): DocumentRefusal | null {
  if (!isPlainName(name)) return 'type';
  if (size > DOCUMENT_MAX_BYTES) return 'too-large';
  return null;
}

/** The title a document starts with: the file's name without its last extension. */
export function documentTitle(name: string): string {
  const ext = extension(name);
  const stem = ext ? name.slice(0, name.length - ext.length - 1) : name;
  return stem.trim() || name.trim();
}
