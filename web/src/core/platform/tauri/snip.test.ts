import { beforeEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.hoisted(() => vi.fn());
vi.mock('@tauri-apps/api/core', () => ({ invoke }));

import { createSnip, parseSnipAnswer } from './snip';

const PNG = [0x89, 0x50, 0x4e, 0x47, 1, 2, 3];

/** The shell's answer: u32 LE header length, JSON header, PNG. */
function answer(head: object | string, png: number[] = []): Uint8Array {
  const json = new TextEncoder().encode(typeof head === 'string' ? head : JSON.stringify(head));
  const out = new Uint8Array(4 + json.length + png.length);
  new DataView(out.buffer).setUint32(0, json.length, true);
  out.set(json, 4);
  out.set(png, 4 + json.length);
  return out;
}

const done = { status: 'done', width: 640, height: 400, copied: true, captureMs: 12, shownMs: 40 };

function buffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

describe('parseSnipAnswer', () => {
  it('reads a finished snip: size, clipboard flag, timings, PNG bytes', () => {
    const r = parseSnipAnswer(buffer(answer(done, PNG)));
    expect(r).toEqual({
      status: 'done',
      png: Uint8Array.from(PNG),
      width: 640,
      height: 400,
      copied: true,
      timings: { captureMs: 12, shownMs: 40 },
    });
  });

  it('takes a plain number array (older Tauri answers)', () => {
    const r = parseSnipAnswer(Array.from(answer(done, PNG)));
    expect(r.status).toBe('done');
    if (r.status === 'done') expect(Array.from(r.png)).toEqual(PNG);
  });

  it('copied is only true when the header says true', () => {
    for (const copied of [false, undefined, 'yes', 1]) {
      const r = parseSnipAnswer(buffer(answer({ ...done, copied }, PNG)));
      expect(r).toMatchObject({ status: 'done', copied: false });
    }
  });

  it('cancelled and busy both mean "nothing taken"', () => {
    expect(parseSnipAnswer(buffer(answer({ status: 'cancelled' })))).toEqual({
      status: 'cancelled',
    });
    expect(parseSnipAnswer(buffer(answer({ status: 'busy' })))).toEqual({ status: 'cancelled' });
  });

  it('cancelled keeps the timings when present', () => {
    const r = parseSnipAnswer(buffer(answer({ status: 'cancelled', captureMs: 5, shownMs: 9 })));
    expect(r).toEqual({ status: 'cancelled', timings: { captureMs: 5, shownMs: 9 } });
  });

  it('unsupported', () => {
    expect(parseSnipAnswer(buffer(answer({ status: 'unsupported' })))).toEqual({
      status: 'unsupported',
    });
  });

  it('an explicit failure and unknown statuses fail', () => {
    expect(parseSnipAnswer(buffer(answer({ status: 'failed' })))).toEqual({ status: 'failed' });
    expect(parseSnipAnswer(buffer(answer({ status: 'whatever' })))).toEqual({ status: 'failed' });
    expect(parseSnipAnswer(buffer(answer({})))).toEqual({ status: 'failed' });
  });

  it('garbage, empty and short input fail instead of throwing', () => {
    expect(parseSnipAnswer(new ArrayBuffer(0))).toEqual({ status: 'failed' });
    expect(parseSnipAnswer([1, 2, 3])).toEqual({ status: 'failed' });
    expect(parseSnipAnswer(buffer(answer('not json {')))).toEqual({ status: 'failed' });
    expect(parseSnipAnswer(buffer(Uint8Array.from([255, 255, 255, 255, 1, 2])))).toEqual({
      status: 'failed',
    });
  });

  it('a header longer than the data (truncated answer) fails', () => {
    const full = answer(done, PNG);
    expect(parseSnipAnswer(buffer(full.subarray(0, 10)))).toEqual({ status: 'failed' });
  });

  it('done without a PNG, size or timings fails', () => {
    expect(parseSnipAnswer(buffer(answer(done, [])))).toEqual({ status: 'failed' });
    expect(parseSnipAnswer(buffer(answer({ ...done, width: 0 }, PNG)))).toEqual({
      status: 'failed',
    });
    expect(parseSnipAnswer(buffer(answer({ ...done, height: undefined }, PNG)))).toEqual({
      status: 'failed',
    });
    expect(parseSnipAnswer(buffer(answer({ ...done, captureMs: undefined }, PNG)))).toEqual({
      status: 'failed',
    });
  });

  it('works on a view into a larger buffer (byteOffset)', () => {
    const inner = answer(done, PNG);
    const outer = new Uint8Array(inner.length + 8);
    outer.set(inner, 8);
    const r = parseSnipAnswer(outer.subarray(8).buffer.slice(8) as ArrayBuffer);
    expect(r.status).toBe('done');
  });
});

describe('createSnip', () => {
  beforeEach(() => {
    invoke.mockReset();
  });
  const win = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120';

  it('exists only in the desktop app on Windows', () => {
    expect(createSnip(true, win)).toBeDefined();
    expect(createSnip(false, win)).toBeUndefined();
    expect(createSnip(true, 'Mozilla/5.0 (X11; Linux x86_64)')).toBeUndefined();
    expect(createSnip(true, 'Mozilla/5.0 (Macintosh; Intel Mac OS X)')).toBeUndefined();
    expect(createSnip(true, 'Mozilla/5.0 (Linux; Android 14)')).toBeUndefined();
  });

  const texts = { idle: 'i', adjust: 'a', confirm: 'c', cancel: 'x' };

  it('invokes screen_snip with texts and hideSelf and parses the answer', async () => {
    invoke.mockResolvedValue(buffer(answer(done, PNG)));
    const r = await createSnip(true, win)!.capture(texts, { hideSelf: true });
    expect(invoke).toHaveBeenCalledWith('screen_snip', { texts, hideSelf: true });
    expect(r.status).toBe('done');
  });

  it('a rejected invoke is a failure, not a throw', async () => {
    invoke.mockImplementation(() => {
      throw new Error('boom');
    });
    expect(await createSnip(true, win)!.capture(texts, { hideSelf: false })).toEqual({
      status: 'failed',
    });
  });

  const keyTexts = { overlay: texts, title: 'T', copied: 'c', notCopied: 'n', failed: 'f' };

  it('sets the global key with its texts and removes it without them', async () => {
    invoke.mockResolvedValue(undefined);
    const snip = createSnip(true, win)!;
    expect(await snip.setHotkey('Ctrl+Shift+S', keyTexts)).toBeNull();
    expect(invoke).toHaveBeenLastCalledWith('desktop_set_snip_hotkey', {
      accelerator: 'Ctrl+Shift+S',
      texts: keyTexts,
    });
    expect(await snip.setHotkey(null, keyTexts)).toBeNull();
    expect(invoke).toHaveBeenLastCalledWith('desktop_set_snip_hotkey', {
      accelerator: null,
      texts: null,
    });
  });

  it("passes the shell's key errors on; anything else is failed", async () => {
    const snip = createSnip(true, win)!;
    invoke.mockRejectedValueOnce('taken');
    expect(await snip.setHotkey('Ctrl+Shift+S', keyTexts)).toBe('taken');
    invoke.mockRejectedValueOnce('invalid');
    expect(await snip.setHotkey('Ctrl+', keyTexts)).toBe('invalid');
    invoke.mockRejectedValueOnce(new Error('boom'));
    expect(await snip.setHotkey('Ctrl+Shift+S', keyTexts)).toBe('failed');
  });
});
