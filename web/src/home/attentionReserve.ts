/**
 * The height "Jetzt wichtig" last stood at on the overview of this device, for this window width (QA 8, Z1). The
 * overview reserves it and draws its cards without waiting for the strip, whose sources are the slowest data of the
 * start (about 3–4 s at 4× CPU); the strip then fills the reserved space and nothing below it moves. Unknown (a first
 * start, another width, a strip that had nothing) means the overview waits for the strip as before. Only a number in
 * this device's storage: nothing of the entries, never synced.
 */
const KEY = 'tm-attention-reserve';
/** Anything taller is not a strip that stood closed; not trusted. */
const MAX = 2000;

export function readAttentionReserve(): number | undefined {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!saved || typeof saved !== 'object') return undefined;
    const { w, h } = saved as { w?: unknown; h?: unknown };
    if (w !== window.innerWidth || typeof h !== 'number' || !(h > 0 && h < MAX)) return undefined;
    return h;
  } catch {
    return undefined;
  }
}

/** Notes the closed strip's height for this width; `undefined` forgets it (the strip had nothing to show). */
export function rememberAttentionReserve(height: number | undefined): void {
  try {
    if (height === undefined || !(height > 0 && height < MAX)) localStorage.removeItem(KEY);
    else
      localStorage.setItem(
        KEY,
        JSON.stringify({ w: window.innerWidth, h: Math.round(height * 100) / 100 }),
      );
  } catch {
    // storage blocked: the overview waits for the strip, as without a note
  }
}
