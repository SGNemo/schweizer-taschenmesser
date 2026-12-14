import { useState } from 'react';
import { tChat } from '@/strings.chat';
import { Button, Icon } from '@/ui';
import styles from '../chat.module.css';
import type { SavingTip as SavingTipId } from '../tokens';

/** Tips hidden per chat for the rest of this session (not stored: a new session may show one again). */
const hiddenTips = new Map<string, Set<SavingTipId>>();

/** Which tips are hidden in this chat; `hide` keeps one away until the app is reloaded. */
export function useHiddenTips(threadId: string): {
  isHidden: (tip: SavingTipId) => boolean;
  hide: (tip: SavingTipId) => void;
} {
  const [, bump] = useState(0);
  return {
    isHidden: (tip) => hiddenTips.get(threadId)?.has(tip) ?? false,
    hide: (tip) => {
      const set = hiddenTips.get(threadId) ?? new Set<SavingTipId>();
      if (set.has(tip)) return;
      set.add(tip);
      hiddenTips.set(threadId, set);
      bump((n) => n + 1);
    },
  };
}

/**
 * A saving tip: a calm inline note (info icon, no warning colour), optional and never blocking. Every
 * tip can be hidden for this chat, and all of them switched off (module setting). Below the text one
 * wrapping row: the tip's action as a normal button, „Ausblenden“ and „Spartipps abschalten“ as quiet
 * text buttons beside it.
 */
export function SavingTip({
  tip,
  title,
  body,
  action,
  onHide,
  onOff,
}: {
  tip: SavingTipId;
  title?: string;
  body: string;
  action?: { label: string; onClick: () => void; disabled?: boolean };
  onHide?: () => void;
  onOff?: () => void;
}) {
  return (
    <div className={styles.tip} role="note" data-testid="chat-tip" data-tip={tip}>
      <Icon name="info" size={18} />
      <div className={styles.tipText}>
        {title ? <p className={styles.tipTitle}>{title}</p> : null}
        <p className={styles.tipBody}>{body}</p>
        {action || onHide || onOff ? (
          <div className={styles.tipActions}>
            {action ? (
              <Button onClick={action.onClick} disabled={action.disabled}>
                {action.label}
              </Button>
            ) : null}
            {onHide ? (
              <Button variant="ghost" className={styles.tipQuiet} onClick={onHide}>
                {tChat.tips.hide}
              </Button>
            ) : null}
            {onOff ? (
              <Button variant="ghost" className={styles.tipQuiet} onClick={onOff}>
                {tChat.tips.off}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
