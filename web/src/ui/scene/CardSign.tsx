import type { ReactNode } from 'react';
import { usePictureShown } from '@/stores/ui';
import { pictureGate } from './gate';
import { signOf, type SignValue } from './signs';
import { pictureWidget, usePictureVars } from './usePictureVars';
import { useSceneEnv } from './useSceneEnv';
import styles from './scene.module.css';

export interface CardSignProps {
  widgetKey: string;
  /** What the head shows without a sign: the card's 22 px grey `SignatureMark`. */
  fallback: ReactNode;
}

/** The sign's value in a module's vars: a number, a list of numbers, or `{ sign: … }` of a spot's vars. */
function signValue(vars: unknown): SignValue {
  if (vars == null) return null;
  if (typeof vars === 'number') return vars;
  if (Array.isArray(vars) && vars.every((n) => typeof n === 'number')) return vars as number[];
  if (typeof vars === 'object' && 'sign' in vars)
    return signValue((vars as { sign: unknown }).sign);
  return null;
}

/**
 * The sign at the end of a card head (CONCEPT-KIT §4, drawn by `home` in place of the grey mark): 32 × 32 px in the
 * module's hue, reading one datum. Under "Aufgeräumt", with "Bild zeigen" off, without a sign, while loading or when
 * the sign has nothing to draw: the fallback (the mark) – the head never jumps between empty and full.
 */
export function CardSign({ widgetKey, fallback }: CardSignProps) {
  const pw = pictureWidget(widgetKey);
  const env = useSceneEnv();
  const shown = usePictureShown(pw?.manifest.id ?? '');
  const sign = signOf(pw?.picture.sign);
  const on = !!pw && !!sign && pictureGate(env.pictures, shown).sign;
  const { vars, probe } = usePictureVars(widgetKey, on);
  const drawing = on && vars != null ? sign!.render(signValue(vars)) : null;
  return (
    <>
      {probe}
      {drawing ? (
        <span
          className={styles.sign}
          aria-hidden="true"
          data-testid="card-sign"
          data-sign={pw?.picture.sign}
        >
          {drawing}
        </span>
      ) : (
        fallback
      )}
    </>
  );
}
