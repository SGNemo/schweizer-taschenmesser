import { useEffect, useState } from 'react';
import { Button } from '@/ui';
import styles from '../routes/todos.module.css';
import { tTodos } from '@/strings.todos';

/** Per device: the hint was shown once (QA 7 T7). */
export const SWIPE_HINT_KEY = 'todos.swipeHintSeen';

function seen(): boolean {
  try {
    return localStorage.getItem(SWIPE_HINT_KEY) === '1';
  } catch {
    return true; // storage blocked: never a hint that would come back on every visit
  }
}

function markSeen(): void {
  try {
    localStorage.setItem(SWIPE_HINT_KEY, '1');
  } catch {
    // storage blocked: nothing to remember
  }
}

/**
 * T7: the rows' swipes (right = done, left = „Auf morgen“) said once, on a touch screen, above the list: one calm line
 * with „Verstanden“. It counts as seen the moment it shows, so it never returns on this device.
 */
export function SwipeHint() {
  // read once (pure, so a double render in development reads the same); the effect then remembers it as seen
  const [show, setShow] = useState(
    () => window.matchMedia?.('(hover: none) and (pointer: coarse)').matches === true && !seen(),
  );
  useEffect(() => {
    if (show) markSeen();
  }, [show]);
  if (!show) return null;
  return (
    <p className={styles.swipeHint} data-testid="todos-swipe-hint">
      <span>{tTodos.swipeHint.text}</span>
      <Button variant="ghost" size="sm" onClick={() => setShow(false)}>
        {tTodos.swipeHint.ok}
      </Button>
    </p>
  );
}
