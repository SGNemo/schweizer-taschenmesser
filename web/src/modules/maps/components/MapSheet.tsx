import { useRef, type ReactNode, type Ref } from 'react';
import { tMaps } from '@/strings.maps';
import styles from '../routes/maps.module.css';

/**
 * The phone's bottom sheet over the map: its head (grip, cards, the switch) always shows, the body (the list) only
 * while the sheet is up. A drag on the grip raises or lowers it; a click toggles it.
 */
export function MapSheet({
  sheetRef,
  up,
  onRaise,
  onLower,
  onToggle,
  head,
  children,
}: {
  sheetRef: Ref<HTMLDivElement>;
  up: boolean;
  /** Dragged up while down. */
  onRaise: () => void;
  /** Dragged down while up. */
  onLower: () => void;
  /** A click (or a keyboard press) on the grip. */
  onToggle: () => void;
  head: ReactNode;
  children: ReactNode;
}) {
  const grip = useRef<{ y: number; moved: boolean }>({ y: 0, moved: false });
  return (
    <div
      ref={sheetRef}
      className={styles.sheet}
      data-up={up}
      aria-label={tMaps.panel.label}
      role="region"
    >
      <div className={styles.sheetHead}>
        <button
          type="button"
          className={styles.grip}
          aria-label={up ? tMaps.panel.lower : tMaps.panel.raise}
          aria-expanded={up}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture?.(e.pointerId);
            grip.current = { y: e.clientY, moved: false };
          }}
          onPointerUp={(e) => {
            const dy = e.clientY - grip.current.y;
            if (Math.abs(dy) < 24) return;
            grip.current.moved = true;
            if (dy < 0 && !up) onRaise();
            if (dy > 0 && up) onLower();
          }}
          onClick={(e) => {
            // A drag already moved the sheet; a keyboard click (`detail` 0) always toggles.
            const dragged = grip.current.moved;
            grip.current.moved = false;
            if (dragged && e.detail !== 0) return;
            onToggle();
          }}
        >
          <span className={styles.gripBar} aria-hidden="true" />
        </button>
        {head}
      </div>
      <div className={styles.sheetBody} hidden={!up}>
        {children}
      </div>
    </div>
  );
}
