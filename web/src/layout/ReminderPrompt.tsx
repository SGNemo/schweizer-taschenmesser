import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ackNotification } from '@/core/notifications/ack';
import { answerDone, answerLater } from '@/core/notifications/answer';
import { baseKey } from '@/core/notifications/policy';
import { useReminderPrompts, type InAppPrompt } from '@/core/notifications/inapp';
import { snoozeOptions, type SnoozeOption } from '@/core/notifications/snooze';
import { getPlatform } from '@/core/platform';
import { useFocusSettings } from '@/core/settings/focus';
import { now } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { Button } from '@/ui';
import styles from './ReminderPrompt.module.css';

/**
 * A reminder that fires while the app is open appears here instead of as an OS popup: one card at a
 * time, "Erledigt" or "Später" with sensible options. Calm: no sound, no motion, no countdown.
 * A screen reader hears it through a polite status that is always mounted (a region that appears
 * with its message is not read); the hide timer waits while the pointer or the focus is on the
 * card (WCAG 2.2.1), and "Später" moves the focus onto the first option instead of losing it.
 */
export function ReminderPrompt() {
  const items = useReminderPrompts((s) => s.items);
  const dismiss = useReminderPrompts((s) => s.dismiss);
  const toast = useUiStore((s) => s.toast);
  const [choosing, setChoosing] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focusedIn, setFocusedIn] = useState(false);
  const optionsRef = useRef<HTMLUListElement>(null);
  const [settings] = useFocusSettings();
  const current: InAppPrompt | undefined = items[0];
  const currentKey = current?.key;
  const seconds = settings.inAppSeconds;
  // A new card starts unheld: the last one went away under the pointer or with the focus in it,
  // and a removed node fires neither pointerleave nor blur (adjusting state during render).
  const [heldFor, setHeldFor] = useState(currentKey);
  if (heldFor !== currentKey) {
    setHeldFor(currentKey);
    setHovered(false);
    setFocusedIn(false);
  }
  const held = choosing || hovered || focusedIn;
  // The card hides itself after the chosen time; the reminder stays open in the notification centre.
  useEffect(() => {
    if (!currentKey || seconds === 0 || held) return;
    const id = window.setTimeout(() => dismiss(currentKey), seconds * 1000);
    return () => window.clearTimeout(id);
  }, [currentKey, seconds, held, dismiss]);
  useEffect(() => {
    if (choosing) optionsRef.current?.querySelector('button')?.focus();
  }, [choosing]);
  const announce = current ? `${t.reminder.label}: ${current.title}` : '';
  const status = (
    <div className="sr-only" role="status" data-testid="reminder-status">
      {announce}
    </div>
  );
  if (!current) return status;

  const options = snoozeOptions(now(), getPlatform().kind, current.ownAnswer === true);
  const done = async () => {
    await answerDone(current);
    setChoosing(false);
    dismiss(current.key);
  };
  // „Öffnen“ answers the reminder but ticks nothing: the person goes to look, the thing stays open.
  const opened = async () => {
    await ackNotification(baseKey(current.key));
    setChoosing(false);
    dismiss(current.key);
  };
  const later = async (option: SnoozeOption) => {
    // A snooze entry, or the source moves its own time (`ownAnswer`); either way the repeats end everywhere.
    await answerLater(current, option);
    setChoosing(false);
    dismiss(current.key);
    toast(t.reminder.snoozed[option]);
  };

  return (
    <>
      {status}
      <section
        className={`${styles.card} ${settings.inAppPosition === 'bottom' ? styles.bottom : ''}`}
        aria-label={t.reminder.label}
        data-testid="reminder-prompt"
        // stays usable above an open cockpit panel (layout/CockpitPanel.tsx)
        data-keep-live=""
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        onFocus={() => setFocusedIn(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocusedIn(false);
        }}
      >
        <span className={styles.label}>{t.reminder.label}</span>
        <span className={styles.title}>{current.title}</span>
        {current.body ? <span className={styles.body}>{current.body}</span> : null}
        {choosing ? (
          <ul ref={optionsRef} className={styles.options} aria-label={t.reminder.later}>
            {options.map((o) => (
              <li key={o}>
                <button type="button" className={styles.option} onClick={() => void later(o)}>
                  {t.reminder.laterOptions[o]}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className={styles.actions}>
            <Button variant="primary" data-autofocus onClick={() => void done()}>
              {current.taken ? t.reminder.taken : t.reminder.done}
            </Button>
            <Button onClick={() => setChoosing(true)}>{t.reminder.later}</Button>
            {current.url ? (
              <Link to={current.url} onClick={() => void (current.ownAnswer ? opened() : done())}>
                {t.reminder.open}
              </Link>
            ) : null}
          </div>
        )}
        {items.length > 1 ? (
          <span className={styles.more}>{t.reminder.more(items.length - 1)}</span>
        ) : null}
      </section>
    </>
  );
}
