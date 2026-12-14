/**
 * Lets the user choose a text file and reads it. Resolves `undefined` when the dialog is dismissed.
 * A plain `<input type=file>` works in the browser, in WebView2 and in the Android WebView (the same
 * approach the backup import uses).
 */
export interface PickedFile {
  name: string;
  text: string;
}

const MAX_BYTES = 10 * 1024 * 1024;
/** Archives may be bigger than a text file; their text content is limited again when unpacked. */
export const MAX_RAW_BYTES = 300 * 1024 * 1024;

/** UTF-16 by its byte order mark (Excel's "Unicode text", some Windows exports); undefined otherwise. */
function utf16ByBom(bytes: ArrayBuffer | Uint8Array): 'utf-16le' | 'utf-16be' | undefined {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (b[0] === 0xff && b[1] === 0xfe) return 'utf-16le';
  if (b[0] === 0xfe && b[1] === 0xff) return 'utf-16be';
  return undefined;
}

/** UTF-16 with a byte order mark, otherwise UTF-8 (a UTF-8 BOM is dropped either way). */
export function decodeUtf(bytes: ArrayBuffer | Uint8Array): string {
  return new TextDecoder(utf16ByBom(bytes) ?? 'utf-8').decode(bytes);
}

/**
 * UTF-16 by its byte order mark, then UTF-8; a file that is not valid UTF-8 (the replacement
 * character appears) is read again as Windows-1252, the encoding many bank exports still use. Plain
 * ASCII and UTF-8 are unaffected.
 */
export function decodeTextBytes(bytes: ArrayBuffer | Uint8Array): string {
  const utf16 = utf16ByBom(bytes);
  if (utf16) return new TextDecoder(utf16).decode(bytes);
  const utf8 = new TextDecoder('utf-8').decode(bytes);
  return utf8.includes('\uFFFD') ? new TextDecoder('windows-1252').decode(bytes) : utf8;
}

/** What to read a chosen file with; `legacyEncoding` = fall back to Windows-1252 (bank exports). */
export interface PickOptions {
  legacyEncoding?: boolean;
}

const readFile = (file: File, opts?: PickOptions): Promise<string> =>
  file.arrayBuffer().then(opts?.legacyEncoding ? decodeTextBytes : decodeUtf);

export function pickTextFile(accept: string, opts?: PickOptions): Promise<PickedFile | undefined> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) return resolve(undefined);
      if (file.size > MAX_BYTES) return reject(new Error('file-too-large'));
      readFile(file, opts).then((text) => resolve({ name: file.name, text }), reject);
    });
    input.addEventListener('cancel', () => resolve(undefined));
    input.click();
  });
}

/** Like `pickTextFile`, several files at once; the empty list means the dialog was dismissed. */
export function pickTextFiles(accept: string): Promise<PickedFile[]> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = true;
    input.addEventListener('change', () => {
      const files = Array.from(input.files ?? []);
      if (files.length === 0) return resolve([]);
      if (files.some((f) => f.size > MAX_BYTES)) return reject(new Error('file-too-large'));
      Promise.all(files.map(async (f) => ({ name: f.name, text: await readFile(f) }))).then(
        resolve,
        reject,
      );
    });
    input.addEventListener('cancel', () => resolve([]));
    input.click();
  });
}

/** The chosen files as bytes (ZIP, ENEX …); the caller unpacks and decodes them in a Worker. */
export function pickRawFiles(
  accept: string,
): Promise<{ name: string; bytes: Uint8Array; modifiedAt?: number }[]> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = true;
    input.addEventListener('change', () => {
      const files = Array.from(input.files ?? []);
      if (files.length === 0) return resolve([]);
      if (files.some((f) => f.size > MAX_RAW_BYTES)) return reject(new Error('file-too-large'));
      Promise.all(
        files.map(async (f) => ({
          name: f.name,
          bytes: new Uint8Array(await f.arrayBuffer()),
          ...(f.lastModified > 0 ? { modifiedAt: f.lastModified } : {}),
        })),
      ).then(resolve, reject);
    });
    input.addEventListener('cancel', () => resolve([]));
    input.click();
  });
}
