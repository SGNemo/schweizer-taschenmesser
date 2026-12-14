import { useId } from 'react';
import { t } from '@/strings';
import { useUiStore, type PicturesChoice as Pictures } from '@/stores/ui';
import styles from './PicturesChoice.module.css';

/** Order on screen: from none to the most (the stored default `playful` sits last). */
const ORDER: readonly Pictures[] = ['tidy', 'subtle', 'playful'];

const label = (v: Pictures) => t.settings.pictures[v];
const hint = (v: Pictures) => t.settings.pictures[`${v}Hint`];

/**
 * A miniature of two cards on a page (96 × 64, tokens only, `aria-hidden`): "Aufgeräumt" grey page and plain cards;
 * "Dezent" the day tone and a small sign; "Verspielt" also a strip of landscape and a small picture in one card.
 */
export function PicturesPreview({ value }: { value: Pictures }) {
  const tidy = value === 'tidy';
  const playful = value === 'playful';
  return (
    <svg
      className={styles.preview}
      viewBox="0 0 96 64"
      width={96}
      height={64}
      aria-hidden="true"
      focusable="false"
      data-preview={value}
    >
      <rect className={tidy ? styles.pageGrey : styles.pageTone} width={96} height={64} />
      {playful ? (
        <g>
          <rect className={styles.sky} width={96} height={20} />
          <path className={styles.summit} d="M30 20 L50 5 L70 20 Z" />
          <path className={styles.snow} d="M45 9 L50 5 L55 9 L50 10 Z" />
          <path className={styles.foot} d="M0 16 Q24 12 48 17 T96 15 L96 20 L0 20 Z" />
        </g>
      ) : null}
      <rect
        className={styles.card}
        x={8}
        y={playful ? 24 : 10}
        width={38}
        height={playful ? 32 : 44}
        rx={4}
      />
      <rect
        className={styles.card}
        x={50}
        y={playful ? 24 : 10}
        width={38}
        height={playful ? 32 : 44}
        rx={4}
      />
      <g className={styles.line}>
        <rect x={13} y={playful ? 30 : 17} width={18} height={3} rx={1.5} />
        <rect x={13} y={playful ? 36 : 24} width={26} height={3} rx={1.5} />
        <rect x={55} y={playful ? 30 : 17} width={18} height={3} rx={1.5} />
        <rect x={55} y={playful ? 36 : 24} width={22} height={3} rx={1.5} />
        {playful ? null : <rect x={13} y={31} width={22} height={3} rx={1.5} />}
      </g>
      {tidy ? null : <circle className={styles.sign} cx={81} cy={playful ? 31.5 : 18.5} r={3} />}
      {playful ? (
        <g>
          <rect className={styles.sky} x={55} y={42} width={28} height={10} rx={2} />
          <path
            className={styles.foot}
            d="M55 49 Q69 45 83 48 L83 50 Q83 52 81 52 L57 52 Q55 52 55 50 Z"
          />
        </g>
      ) : null}
    </svg>
  );
}

/**
 * The three "Bilder" choices as radio rows (settings) or large cards (setup): one tab stop, arrows move, the choice
 * applies at once (no save button). Each choice's hint is its description.
 */
export function PicturesChoice({
  variant = 'rows',
  name = 'pictures',
}: {
  variant?: 'rows' | 'cards';
  name?: string;
}) {
  const value = useUiStore((s) => s.pictures);
  const setPictures = useUiStore((s) => s.setPictures);
  const id = useId();
  const p = t.settings.pictures;
  return (
    <fieldset className={styles.group} data-variant={variant} data-testid={`pictures-${variant}`}>
      <legend className={styles.legend}>{p.title}</legend>
      <div className={styles.list}>
        {ORDER.map((v) => (
          <label key={v} className={styles.choice} data-testid={`pictures-choice-${v}`}>
            <input
              className={styles.input}
              type="radio"
              name={`${name}-${id}`}
              value={v}
              checked={value === v}
              aria-labelledby={`${id}-${v}-title`}
              aria-describedby={`${id}-${v}-hint`}
              onChange={() => setPictures(v)}
            />
            <PicturesPreview value={v} />
            <span className={styles.text}>
              <span className={styles.title} id={`${id}-${v}-title`}>
                {label(v)}
              </span>
              <span className={styles.hint} id={`${id}-${v}-hint`}>
                {hint(v)}
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
