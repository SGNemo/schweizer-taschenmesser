import { useEffect, useRef, useState } from 'react';
import { t } from '@/strings';
import { Button, Dialog, Form, FormActions, TextField } from '@/ui';
import { isEan } from '../logic';
import styles from './ScanDialog.module.css';
import { tPantry } from '@/strings.pantry';

interface DetectorLike {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}
type DetectorCtor = new (opts: { formats: string[] }) => DetectorLike;

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];

/** The browser's own barcode detector (Chrome on Android, macOS); where it is missing, typing the number still works. */
const detectorCtor = (): DetectorCtor | undefined =>
  (globalThis as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;

/**
 * Scan a product barcode with the camera (the video never leaves the device, nothing is looked up online) or type the
 * number. The caller decides what a number means: the item that has it gets one more, an unknown number starts a new item.
 */
export function ScanDialog({
  open,
  onClose,
  onCode,
}: {
  open: boolean;
  onClose: () => void;
  onCode: (code: string) => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={tPantry.scan.title}>
      {open ? <Body onCode={onCode} onClose={onClose} /> : null}
    </Dialog>
  );
}

function Body({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const s = tPantry.scan;
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [active, setActive] = useState(false);
  const [error, setError] = useState('');
  const [typed, setTyped] = useState('');
  const [typedError, setTypedError] = useState('');
  const supported = detectorCtor() !== undefined && !!navigator.mediaDevices?.getUserMedia;

  // A code counts once: detect() calls can resolve together, and "Übernehmen" can be pressed twice.
  const handled = useRef(false);
  // A camera that only answers after the dialog closed is stopped at once.
  const mounted = useRef(false);

  const stopTracks = () => {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
  };

  const stop = () => {
    stopTracks();
    setActive(false);
  };

  const finish = (code: string) => {
    if (handled.current) return;
    handled.current = true;
    stop();
    onCode(code);
  };

  useEffect(() => {
    if (!active) return;
    const Detector = detectorCtor();
    if (!Detector) return;
    const detector = new Detector({ formats: FORMATS });
    let alive = true;
    let busy = false;
    const timer = setInterval(() => {
      const el = video.current;
      if (busy || !el || el.readyState < 2) return;
      busy = true;
      void detector
        .detect(el)
        .then((codes) => {
          const value = codes.map((c) => c.rawValue).find(isEan);
          if (!alive || !value || handled.current) return;
          handled.current = true;
          stream.current?.getTracks().forEach((track) => track.stop());
          stream.current = null;
          setActive(false);
          onCode(value);
        })
        .catch(() => undefined)
        .finally(() => {
          busy = false;
        });
    }, 250);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [active, onCode]);

  // The camera is never left on when the dialog closes.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      stopTracks();
    };
  }, []);

  async function start() {
    setError('');
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      if (!mounted.current || handled.current) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      stopTracks();
      stream.current = media;
      setActive(true);
      requestAnimationFrame(() => {
        if (video.current) {
          video.current.srcObject = media;
          void video.current.play().catch(() => undefined);
        }
      });
    } catch {
      setError(s.denied);
    }
  }

  return (
    <div className={styles.body}>
      {supported ? (
        active ? (
          <>
            <video ref={video} className={styles.video} muted playsInline aria-label={s.scanning} />
            <p role="status">{s.scanning}</p>
            <Button onClick={stop}>{s.stop}</Button>
          </>
        ) : (
          <Button variant="primary" onClick={() => void start()}>
            {s.start}
          </Button>
        )
      ) : (
        <p role="status">{s.unsupported}</p>
      )}
      {error ? <p role="alert">{error}</p> : null}
      <Form
        onSubmit={() => {
          const code = typed.replace(/\s+/g, '');
          if (!isEan(code)) return setTypedError(s.badCode);
          finish(code);
        }}
      >
        <TextField
          label={s.typed}
          value={typed}
          onChange={(e) => {
            setTyped(e.target.value);
            setTypedError('');
          }}
          error={typedError}
          inputMode="numeric"
          autoComplete="off"
        />
        <FormActions>
          <Button onClick={onClose}>{t.actions.cancel}</Button>
          <Button type="submit" variant="primary">
            {s.use}
          </Button>
        </FormActions>
      </Form>
    </div>
  );
}
