import { useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchRemoteImages,
  mailDocument,
  sanitizeMailHtml,
  textToHtml,
} from '@/core/mail/sanitize';
import { getPlatform } from '@/core/platform';
import { t } from '@/strings';
import { Button, Dialog, Icon } from '@/ui';
import { linkDecision } from '../linkCheck';
import styles from './mail.module.css';
import { tMail } from '@/strings.mail';

/**
 * Shows one mail body. The HTML is sanitised (`sanitizeMailHtml`), then rendered in an iframe with
 * `sandbox="allow-same-origin"` only: scripts cannot run in it (no `allow-scripts`), the document carries
 * its own CSP (`default-src 'none'`), and the app reads the frame solely to size it and to open links in the
 * system browser instead of inside the frame. External images stay blocked until the user loads them.
 */
export function MailFrame({
  subject,
  html,
  text,
  cid,
  autoLoadImages,
}: {
  subject: string;
  html?: string;
  text?: string;
  /** Content-ID → data URL of inline images. */
  cid: Record<string, string>;
  autoLoadImages: boolean;
}) {
  const [images, setImages] = useState<Record<string, string>>({});
  const [loadingImages, setLoadingImages] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(120);
  // M6: a link that names another site than it goes to waits here for a yes
  const [asking, setAsking] = useState<{ href: string; host: string }>();

  const source = html ?? (text ? textToHtml(text) : '');
  const result = useMemo(() => sanitizeMailHtml(source, { images, cid }), [source, images, cid]);
  const doc = useMemo(
    () => mailDocument(result.html || `<p>${tMail.view.noBody}</p>`),
    [result.html],
  );

  async function loadImages() {
    setLoadingImages(true);
    try {
      setImages(await fetchRemoteImages(result.remoteImages, getPlatform().fetch));
    } finally {
      setLoadingImages(false);
    }
  }

  const pending = result.remoteImages.length > 0 && Object.keys(images).length === 0;
  const imageKey = result.remoteImages.join('\n');
  useEffect(() => {
    if (!autoLoadImages || !pending) return;
    let alive = true;
    void fetchRemoteImages(imageKey.split('\n'), getPlatform().fetch).then(
      (loaded) => alive && setImages(loaded),
    );
    return () => {
      alive = false;
    };
  }, [autoLoadImages, pending, imageKey]);

  // Images that are never fetched (plain http, home network) count into the line only while nothing was
  // loaded: once the user (or „Immer laden“) has loaded what can load, the line names what is still out.
  const loaded = Object.keys(images).length > 0;
  const missing = result.blocked + (loaded || autoLoadImages ? 0 : result.withheld);

  function onLoad() {
    const document_ = frame.current?.contentDocument;
    if (!document_) return;
    setHeight(Math.min(document_.documentElement.scrollHeight + 4, 6000));
    document_.addEventListener('click', (e) => {
      // `area` too: the sanitiser drops image maps, this is the second line should one slip through.
      const anchor = (e.target as Element | null)?.closest?.('a,area');
      if (!anchor) return;
      e.preventDefault();
      const decision = linkDecision(anchor.textContent ?? '', anchor.getAttribute('href') ?? '');
      if ('open' in decision) void getPlatform().app.openUrl(decision.open);
      else if ('ask' in decision) setAsking({ href: decision.ask, host: decision.host });
    });
  }

  return (
    <div className={styles.frameBox}>
      {missing > 0 || result.trackers > 0 ? (
        <div className={styles.imageBar} role="status">
          {/* E1: what the guard held back, as icon chips (an image off, a tracker removed), then the one verb. */}
          {missing > 0 ? (
            <span className={styles.imageChip}>
              <Icon name="image" size={16} />
              {tMail.view.blockedImages(missing)}
            </span>
          ) : null}
          {result.trackers > 0 ? (
            <span className={styles.imageChip}>
              <Icon name="eyeOff" size={16} />
              {tMail.view.trackers(result.trackers)}
            </span>
          ) : null}
          {result.blocked > 0 ? (
            <Button disabled={loadingImages} onClick={() => void loadImages()}>
              {loadingImages ? tMail.view.loadingImages : tMail.view.loadImages}
            </Button>
          ) : null}
        </div>
      ) : null}
      <iframe
        ref={frame}
        title={tMail.view.frameTitle(subject)}
        className={styles.frame}
        style={{ height }}
        sandbox="allow-same-origin"
        referrerPolicy="no-referrer"
        srcDoc={doc}
        onLoad={onLoad}
      />
      <Dialog
        open={asking !== undefined}
        onClose={() => setAsking(undefined)}
        title={tMail.view.linkAskTitle}
        footer={
          <>
            <Button onClick={() => setAsking(undefined)} data-autofocus>
              {t.actions.cancel}
            </Button>
            <Button
              onClick={() => {
                const href = asking?.href;
                setAsking(undefined);
                if (href) void getPlatform().app.openUrl(href);
              }}
            >
              {tMail.view.linkAskOpen}
            </Button>
          </>
        }
      >
        <p>{asking ? tMail.view.linkAsk(asking.host) : null}</p>
      </Dialog>
    </div>
  );
}
