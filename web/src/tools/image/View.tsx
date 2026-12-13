import { formatBytes } from '@/core/i18n/format';
import { useEffect, useRef, useState } from 'react';
import { getPlatform } from '@/core/platform';
import { mayOpenPicker, useDirectStart, useToolLaunch } from '@/core/tools/launch';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { Button, FileField, patternStyles, SelectField, TextField } from '@/ui';
import { num } from '../shared';
import styles from '../tools.module.css';
import { convert, readSize, type Converted } from './convert';
import { CROP_RATIOS, FORMATS, formatOf, outName, type CropRatio, type OutType } from './logic';

const s = t.tools.image;
const INPUT_ID = 'image-input';

/**
 * Started from the overview (pinned chip) the file picker opens at once; given up there (where the browser reports
 * it) or once the result is saved, the overview is back.
 */
export default function ImageTool() {
  const [file, setFile] = useState<File | null>(null);
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  /** Bumped on every pick: a slow read or conversion of an earlier picture must not land on a newer one. */
  const seq = useRef(0);
  const [type, setType] = useState<OutType>('image/webp');
  const [quality, setQuality] = useState(85);
  const [maxSide, setMaxSide] = useState('1920');
  const [crop, setCrop] = useState<CropRatio>('none');
  const [result, setResult] = useState<(Converted & { url: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useUiStore((st) => st.toast);
  const launch = useToolLaunch();

  // The preview URL is created with the result and released when it is replaced or the tool closes.
  const liveUrl = useRef<string | null>(null);
  const setResultWithUrl = (r: Converted | null) => {
    if (liveUrl.current) URL.revokeObjectURL(liveUrl.current);
    liveUrl.current = r ? URL.createObjectURL(r.blob) : null;
    setResult(r && liveUrl.current ? { ...r, url: liveUrl.current } : null);
  };
  useEffect(
    () => () => {
      if (liveUrl.current) URL.revokeObjectURL(liveUrl.current);
    },
    [],
  );

  useDirectStart(() => {
    const input = document.getElementById(INPUT_ID);
    if (!(input instanceof HTMLInputElement) || !mayOpenPicker()) return;
    // Only this first picker: closed without a file, the start is given up.
    const first = new AbortController();
    input.addEventListener(
      'cancel',
      () => {
        first.abort();
        launch.done();
      },
      { signal: first.signal },
    );
    input.addEventListener('change', () => first.abort(), { signal: first.signal });
    input.click();
  });

  async function pick(f: File | undefined) {
    const mine = ++seq.current;
    setResultWithUrl(null);
    setError(null);
    setBusy(false);
    setFile(f ?? null);
    setDims(null);
    if (!f) return;
    try {
      const size = await readSize(f);
      if (mine === seq.current) setDims(size);
    } catch {
      if (mine === seq.current) setError(s.failed);
    }
  }

  async function run() {
    if (!file || !dims) return;
    const mine = seq.current;
    setBusy(true);
    setError(null);
    try {
      const r = await convert(file, dims, {
        type,
        quality: quality / 100,
        maxSide: num(maxSide),
        crop,
      });
      if (mine === seq.current) setResultWithUrl(r);
    } catch {
      if (mine === seq.current) {
        setResultWithUrl(null);
        setError(s.encodeFailed);
      }
    } finally {
      if (mine === seq.current) setBusy(false);
    }
  }

  async function save() {
    if (!result || !file) return;
    const r = await getPlatform().saveFile({
      fileName: outName(file.name, type),
      data: result.blob,
      mime: type,
    });
    if (r === 'saved') {
      toast(s.saved);
      launch.done();
    }
  }

  const pct = result && file ? Math.round((1 - result.blob.size / file.size) * 100) : 0;

  return (
    <div className={styles.stack}>
      <FileField
        id={INPUT_ID}
        label={s.file}
        buttonLabel={s.pick}
        accept="image/*"
        fileName={file ? file.name : null}
        onFiles={(files) => void pick(files[0])}
      />
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      {file && dims ? (
        <>
          <p className={styles.muted} data-testid="image-source">
            {s.source(dims.w, dims.h, formatBytes(file.size))}
          </p>
          <div className={styles.row}>
            <div className={styles.grow}>
              <SelectField
                label={s.format}
                value={type}
                onChange={(e) => setType(e.target.value as OutType)}
              >
                {FORMATS.map((f) => (
                  <option key={f.type} value={f.type}>
                    {f.label}
                  </option>
                ))}
              </SelectField>
            </div>
            <div className={styles.grow}>
              <TextField
                label={s.maxSide}
                hint={s.maxSideHint}
                value={maxSide}
                onChange={(e) => setMaxSide(e.target.value)}
                inputMode="numeric"
                autoComplete="off"
              />
            </div>
          </div>
          <div className={styles.row}>
            <div className={styles.grow}>
              <SelectField
                label={s.crop}
                value={crop}
                onChange={(e) => setCrop(e.target.value as CropRatio)}
              >
                {CROP_RATIOS.map((r) => (
                  <option key={r} value={r}>
                    {r === 'none' ? s.cropNone : r}
                  </option>
                ))}
              </SelectField>
            </div>
            {formatOf(type).lossy ? (
              <div className={styles.grow}>
                <label htmlFor="image-quality">
                  {s.quality}: {quality} %
                </label>
                <input
                  id="image-quality"
                  type="range"
                  min={40}
                  max={100}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                />
              </div>
            ) : null}
          </div>
          <div className={styles.row}>
            <Button variant="primary" onClick={() => void run()} disabled={busy}>
              {s.convert}
            </Button>
          </div>
        </>
      ) : null}
      {result && file ? (
        <div className={styles.stack} data-testid="image-result">
          <p role="status">
            {s.result(
              result.width,
              result.height,
              formatBytes(result.blob.size),
              formatOf(type).label,
            )}
          </p>
          <p className={styles.muted}>{pct > 0 ? s.smaller(pct) : s.larger}</p>
          {result.url ? (
            <img
              src={result.url}
              alt={s.preview}
              className={patternStyles.previewImage}
              decoding="async"
            />
          ) : null}
          <div className={styles.row}>
            <Button onClick={() => void save()}>{s.save}</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
