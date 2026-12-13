import { formatBytes } from '@/core/i18n/format';
import { useEffect, useRef, useState } from 'react';
import { getPlatform } from '@/core/platform';
import type { ExchangeFile, ExchangeService } from '@/core/platform/types';
import { Button, Icon, IconButton } from '@/ui';

import { sendRequested } from '../services';
import styles from '../exchange.module.css';
import { tExchange } from '@/strings.exchange';

/**
 * „Zwischenablage senden“ (package 4, phone only): the clipboard is read once, on this tap – never in the
 * background, never shown here. What the source app marked as confidential is sent only after „Senden“; what Nemo
 * itself copied as a secret (`writeSensitive`) is never offered. The PC shows it as a clipboard card with „Kopieren“
 * only and never writes its own clipboard by itself. X1: the button is an icon in the send bar; the question and the
 * line take a row of their own under the bar (`display: contents` keeps all three in the bar's flow).
 */
export function ClipSend({ ex }: { ex: ExchangeService }) {
  const read = getPlatform().clipboard.readOnTap;
  const [line, setLine] = useState<string | null>(null);
  /** A confidential text waiting for „Senden“ / „Nicht senden“ (memory only, gone with either answer). */
  const [held, setHeld] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const decline = useRef<HTMLButtonElement>(null);
  /** The question took the button's place: focus moves to „Nicht senden“, and back to the button after the answer. */
  const asked = useRef(false);
  useEffect(() => {
    if (held !== null) {
      asked.current = true;
      decline.current?.focus();
    } else if (asked.current) {
      asked.current = false;
      button.current?.focus();
    }
  }, [held]);
  if (!read) return null;

  async function send(body: string) {
    const outcome = await sendRequested(ex, { body, clip: true });
    // queued: the card in the conversation says the rest
    setLine(
      outcome === 'queued'
        ? null
        : outcome === 'too-long'
          ? tExchange.clip.tooLong
          : tExchange.compose.failed,
    );
  }

  async function tap() {
    if (!read || busy) return;
    setBusy(true);
    setLine(null);
    setHeld(null);
    try {
      const clip = await read();
      if (!clip?.text.trim()) setLine(tExchange.clip.empty);
      else if (clip.own) setLine(tExchange.clip.own);
      else if (clip.sensitive) setHeld(clip.text);
      else await send(clip.text);
    } catch {
      setLine(tExchange.clip.unreadable);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.clip}>
      {held === null ? (
        <IconButton
          ref={button}
          label={tExchange.clip.send}
          disabled={busy}
          onClick={() => void tap()}
          data-testid="exchange-clip"
        >
          <Icon name="clipboard" />
        </IconButton>
      ) : (
        <div role="group" aria-labelledby="exchange-clip-ask" className={styles.clipAsk}>
          <p id="exchange-clip-ask" className={styles.note}>
            {tExchange.clip.sensitive}
          </p>
          <div className={styles.actions}>
            <Button
              ref={decline}
              variant="secondary"
              onClick={() => {
                setHeld(null);
                setLine(tExchange.clip.cancelled);
              }}
            >
              {tExchange.clip.cancel}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                const body = held;
                setHeld(null);
                void send(body);
              }}
            >
              {tExchange.clip.confirm}
            </Button>
          </div>
        </div>
      )}
      {line ? (
        <p
          role="status"
          className={`${styles.note} ${styles.clipRow}`}
          data-testid="exchange-clip-note"
        >
          {line}
        </p>
      ) : null}
    </div>
  );
}

/** From this share of the 2 GB the phone's received files take, one calm line says how to make room. */
export const TIGHT_SHARE = 0.8;

/**
 * Phone (package 4): received files stay in the app's own storage and count against its 2 GB; when that gets tight,
 * one calm line with the way out (save what to keep, remove the card – the file goes with it on the phone). Read
 * again whenever a received file is done or removed.
 */
export function SpaceLine({ ex, files }: { ex: ExchangeService; files: ExchangeFile[] }) {
  const [space, setSpace] = useState<{ used: number; cap: number } | null>(null);
  const received = files.filter((f) => f.direction === 'in' && f.state === 'done').length;
  useEffect(() => {
    if (!ex.space) return;
    let gone = false;
    void ex
      .space()
      .then((s) => {
        if (!gone) setSpace(s);
      })
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [ex, received]);
  if (!space || space.cap <= 0 || space.used < space.cap * TIGHT_SHARE) return null;
  return (
    <p className={styles.note} data-testid="exchange-space">
      {tExchange.files.spaceTight(formatBytes(space.used), formatBytes(space.cap))}
    </p>
  );
}
