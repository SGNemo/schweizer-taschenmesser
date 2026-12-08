import { useEffect, useRef, useState } from 'react';
import { getPlatform } from '@/core/platform';
import type { SnipTimings } from '@/core/platform/types';
import { mayOpenPicker, useDirectStart, useToolLaunch } from '@/core/tools/launch';
import { now } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { Button, Checkbox } from '@/ui';
import { kit } from '../kit';
import styles from '../tools.module.css';
import { canShareImage, captureFrame, copyImage, countDown, shareImage } from './capture';
import {
  canCaptureScreen,
  CAPTURE_DELAY_SECONDS,
  classifyCaptureError,
  screenshotFileName,
} from './logic';

const s = t.tools.screenshot;

interface Shot {
  blob: Blob;
  url: string;
  width: number;
  height: number;
  /** Native snip only: trigger → frozen picture / overlay on screen (ms). */
  timings?: SnipTimings;
}

/**
 * One button. In the Windows app the screens freeze and the user drags a region or clicks a window (native
 * overlay, straight onto the clipboard); elsewhere the browser asks for a screen, window or tab. Either
 * way the picture lives only on this page until it is saved, copied or discarded.
 *
 * Started from the overview (pinned chip) the capture begins at once: the native region pick, or the browser's
 * screen chooser while the click still counts. Given up, or the native snip on the clipboard, the overview is back;
 * a browser picture stays until it is saved, copied, shared or discarded, then the overview is back.
 */
export default function ScreenshotTool() {
  const toast = useUiStore((st) => st.toast);
  const launch = useToolLaunch();
  const [shot, setShot] = useState<Shot | undefined>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [delayed, setDelayed] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const stopped = useRef(false);
  const [native, setNative] = useState(() => getPlatform().snip);
  const supported = !!native || canCaptureScreen();

  useEffect(() => () => (shot ? URL.revokeObjectURL(shot.url) : undefined), [shot]);
  // Closing the sheet during the pause or the picker ends the capture (stream stops, no frame is kept).
  useEffect(() => {
    // Set again on (development re-)mount, so a capture started at once is not taken for a closed sheet.
    stopped.current = false;
    return () => {
      stopped.current = true;
    };
  }, []);
  // From the overview: start right away; the browser's chooser only while the click still lends permission.
  useDirectStart(() => {
    if (supported && (native || mayOpenPicker())) void take();
  });

  async function takeBrowser() {
    const frame = await captureFrame({
      delaySeconds: delayed ? CAPTURE_DELAY_SECONDS : 0,
      onTick: setSecondsLeft,
      cancelled: () => stopped.current,
    });
    if (stopped.current) return; // gone meanwhile: an object URL now would never be revoked
    setShot({ ...frame, url: URL.createObjectURL(frame.blob) });
  }

  /** `false`: the native snip is not available after all; the browser's capture takes over. */
  async function takeNative(): Promise<boolean> {
    if (!native) return false;
    if (delayed)
      await countDown(CAPTURE_DELAY_SECONDS, {
        onTick: setSecondsLeft,
        cancelled: () => stopped.current,
      });
    setSecondsLeft(0);
    // With the pause the user may want Nemo itself in the picture; without it Nemo steps aside.
    const result = await native.capture(
      {
        idle: s.overlayIdle,
        adjust: s.overlayAdjust,
        confirm: s.overlayConfirm,
        cancel: s.stop,
      },
      { hideSelf: !delayed },
    );
    if (result.status === 'unsupported') {
      setNative(undefined);
      return false;
    }
    if (stopped.current) return true;
    if (result.status === 'cancelled') {
      setMessage(s.cancelled);
      launch.done();
    } else if (result.status === 'failed') setMessage(s.failed);
    else {
      const blob = new Blob([result.png as BlobPart], { type: 'image/png' });
      setShot({
        blob,
        url: URL.createObjectURL(blob),
        width: result.width,
        height: result.height,
        timings: result.timings,
      });
      toast(result.copied ? s.snipCopied : s.snipNotCopied);
      // On the clipboard: the work is done (the toast says so). Not copied: the picture stays to save it.
      if (result.copied) launch.done();
    }
    return true;
  }

  async function take() {
    setBusy(true);
    setMessage('');
    stopped.current = false;
    try {
      if (!(await takeNative())) await takeBrowser();
    } catch (e) {
      const kind = classifyCaptureError(e);
      setMessage(
        kind === 'cancelled' ? s.cancelled : kind === 'unsupported' ? s.unsupported : s.failed,
      );
      if (kind === 'cancelled') launch.done();
    } finally {
      setBusy(false);
      setSecondsLeft(0);
    }
  }

  async function save() {
    if (!shot) return;
    const r = await getPlatform().saveFile({
      fileName: screenshotFileName(new Date(now())),
      data: shot.blob,
      mime: 'image/png',
    });
    if (r === 'saved') launch.done();
  }

  async function copy() {
    if (!shot) return;
    const ok = await copyImage(shot.blob);
    toast(ok ? s.copied : s.copyFailed);
    if (ok) launch.done();
  }

  async function share() {
    if (!shot) return;
    if (await shareImage(shot.blob, screenshotFileName(new Date(now())))) launch.done();
  }

  if (!supported)
    return (
      <p className={styles.muted} data-testid="screenshot-unsupported">
        {s.unsupported}
      </p>
    );

  return (
    <div className={styles.stack}>
      <p className={styles.muted}>{native ? s.snipHint : s.hint}</p>
      <div className={styles.row}>
        <Button
          variant="primary"
          onClick={() => void take()}
          disabled={busy}
          data-autofocus
          data-testid="screenshot-take"
        >
          {native ? (shot ? s.snipAgain : s.snip) : shot ? s.again : s.take}
        </Button>
        <Checkbox
          label={s.delay(CAPTURE_DELAY_SECONDS)}
          checked={delayed}
          disabled={busy}
          onChange={(e) => setDelayed(e.target.checked)}
        />
      </div>
      {secondsLeft > 0 ? (
        <div className={styles.row}>
          <p role="status" className={styles.muted} data-testid="screenshot-countdown">
            {s.countdown(secondsLeft)}
          </p>
          <Button variant="ghost" onClick={() => (stopped.current = true)}>
            {s.stop}
          </Button>
        </div>
      ) : null}
      {message ? (
        <p role="status" className={styles.muted}>
          {message}
        </p>
      ) : null}
      {shot ? (
        <>
          <div className={kit.mat}>
            <img
              src={shot.url}
              alt={s.alt(shot.width, shot.height)}
              data-testid="screenshot-preview"
              // Measured latency of the native snip, for checks in the developer tools (not shown).
              data-capture-ms={shot.timings?.captureMs}
              data-shown-ms={shot.timings?.shownMs}
              className={kit.matImage}
            />
          </div>
          <div className={styles.row}>
            <Button onClick={() => void save()}>{s.save}</Button>
            <Button onClick={() => void copy()}>{s.copy}</Button>
            {canShareImage(shot.blob) ? (
              <Button onClick={() => void share()}>{s.share}</Button>
            ) : null}
            <Button
              variant="ghost"
              onClick={() => {
                setShot(undefined);
                launch.done();
              }}
            >
              {s.discard}
            </Button>
          </div>
        </>
      ) : null}
    </div>
  );
}
