import { useState } from 'react';
import type { ModuleHue } from '@/core/modules/types';
import { t } from '@/strings';
import { useUiStore } from '@/stores/ui';
import { Icon, type IconName } from './icons';
import styles from './LeadPlate.module.css';

/** Up to two initials of a name („Anna Beispiel“ → „AB“, „stadtwerke“ → „S“); by code point, so an umlaut or a surrogate pair stays whole. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  const first = (w: string) => [...w][0] ?? '';
  const last = words.length > 1 ? first(words[words.length - 1]!) : '';
  return (first(words[0]!) + last).toLocaleUpperCase();
}

export type LeadFace = 'picture' | 'icon' | 'initials' | 'percent';

/**
 * What the plate draws in its middle. A picture wins while "Bilder" is not "Aufgeräumt" and it loads; under
 * "Aufgeräumt" a ring that carries information (`label`) shows its value as text, a decorative one just loses its arc;
 * otherwise the icon, then the initials.
 */
export function leadFace(
  p: { icon?: IconName; name?: string; picture?: string; ring?: number; label?: string },
  tidy: boolean,
  broken = false,
): LeadFace {
  if (p.picture && !tidy && !broken) return 'picture';
  if (p.ring !== undefined && p.label && tidy) return 'percent';
  if (p.icon) return 'icon';
  return 'initials';
}

/**
 * The lead plate of a row (CONCEPT ui-ideas-2026-12 P4): one size (40 px), in the module's hue. It draws an icon,
 * initials, a picture (a cover, a favicon) or a ring around the icon or initials. Decoration by default – the row's
 * title stands beside it; give `label` only when the plate says something the row does not (the ring's value).
 * With "Bilder: Aufgeräumt" a picture falls back to the icon or initials and a ring loses its arc (a labelled one
 * shows its value as text instead).
 */
export function LeadPlate({
  icon,
  name,
  picture,
  ring,
  hue,
  label,
}: {
  icon?: IconName;
  /** The initials come from it („Anna Beispiel“ → „AB“). */
  name?: string;
  /** Address of a picture; it fills the plate. A broken one falls back like "Aufgeräumt": give `icon` or `name` too. */
  picture?: string;
  /** 0–100: an arc in the hue around the icon or initials. */
  ring?: number;
  /** The module's hue; without it the plate takes the hue of the page it sits on. */
  hue?: ModuleHue;
  /** The accessible name when the plate carries information (role `img`); without it the plate is hidden from it. */
  label?: string;
}) {
  const tidy = useUiStore((s) => s.pictures === 'tidy');
  const [broken, setBroken] = useState<string | undefined>(undefined);
  const face = leadFace({ icon, name, picture, ring, label }, tidy, broken === picture);
  const pct =
    ring !== undefined && Number.isFinite(ring) ? Math.round(Math.max(0, Math.min(100, ring))) : 0;
  const r = 18;
  const c = 2 * Math.PI * r;
  const a11y = label
    ? {
        role: 'img' as const,
        'aria-label': ring === undefined ? label : `${label}: ${t.ui.rowPieces.percent(pct)}`,
      }
    : { 'aria-hidden': true as const };
  return (
    <span
      className={styles.plate}
      data-hue={hue}
      data-face={face}
      data-ring={ring === undefined ? undefined : ''}
      {...a11y}
    >
      {ring !== undefined && !tidy ? (
        <svg className={styles.ring} viewBox="0 0 40 40" aria-hidden="true">
          <circle className={styles.track} cx="20" cy="20" r={r} />
          <circle
            className={styles.arc}
            cx="20"
            cy="20"
            r={r}
            strokeDasharray={`${(c * pct) / 100} ${c}`}
            transform="rotate(-90 20 20)"
          />
        </svg>
      ) : null}
      {face === 'picture' ? (
        <img
          className={styles.picture}
          src={picture}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setBroken(picture)}
        />
      ) : face === 'percent' ? (
        <span className={styles.text}>{t.ui.rowPieces.percent(pct)}</span>
      ) : face === 'icon' ? (
        <Icon name={icon!} size={ring === undefined ? 20 : 16} />
      ) : (
        <span className={styles.text}>{initialsOf(name ?? '')}</span>
      )}
    </span>
  );
}
